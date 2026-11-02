import { useConstant } from '../useConstant';
import { useEntityReturn } from '../useEntityReturn';
import { useEntityRootExec } from '../useEntityRootExec';
import { useThrottleUpdate } from '../useThrottleUpdate';
import { ContextualUseCaseHookOptions } from '../useUseCase/types';
import { EntityStore } from '@mic-rexjs/usecases';
import { useLatest, useMemoizedFn, useUpdateEffect } from 'ahooks';
import { useRef } from 'react';
import { Statuses } from '@/enums/Statuses';
import { triggerWatchers } from '@/methods/triggerWatchers';
import { UnknownReducerMap } from '@/types';
import { lifecycleEventUseCase } from '@/usecases/lifecycleEventUseCase';

export const useEntity = <T, TReducers extends UnknownReducerMap<T>>(
  store: EntityStore<T>,
  // 强制传入 `reducers` 参数，目的是让该 `hook` 一定在 `useReducers` 之后执行
  reducers: TReducers,
  statuses: Statuses,
  options: ContextualUseCaseHookOptions<T>,
): T => {
  const { value: entity } = store;
  const update = useThrottleUpdate();
  const optionsRef = useLatest(options);
  const prevEntityRef = useRef(entity);
  const hasEntity = (statuses & Statuses.Entity) === Statuses.Entity;
  const lifecycleReducers = useConstant(lifecycleEventUseCase);
  const { createLifecycleKey, bindLifecycleEventsKey, getLifecycleEvents, deleteLifecycleEvents } = lifecycleReducers;

  const lifecycleKey = useConstant((): React.Key => {
    return createLifecycleKey();
  });

  const onTriggerWatchers = useMemoizedFn((newEntity: T, oldEntity: T): void => {
    const { watch } = optionsRef.current;

    if (!watch) {
      return;
    }

    triggerWatchers(watch, newEntity, oldEntity);
  });

  const onEntityUpdate = useMemoizedFn((newEntity: T): void => {
    const { current: prevEntity } = prevEntityRef;

    if (!hasEntity) {
      return;
    }

    if (prevEntity === newEntity) {
      return;
    }

    const { onUpdate, onAdopt, onDiscard } = getLifecycleEvents(lifecycleKey);

    prevEntityRef.current = newEntity;

    onTriggerWatchers(newEntity, prevEntity as T);
    onDiscard?.(prevEntity);
    onAdopt?.(newEntity, prevEntity);
    onUpdate?.(newEntity, prevEntity);
  });

  const onEntityUpdateEffect = useMemoizedFn((): void => {
    // 不能使用 `entity` 变量，因为 `effect` 执行的有延迟，`entity` 可能已经被更新了
    onEntityUpdate(store.value);
  });

  const onEntityLifecycleChange = useMemoizedFn(async (newEntity: T, oldEntity: T): Promise<void> => {
    const { onChange } = getLifecycleEvents(lifecycleKey);
    let result = onChange?.(newEntity, oldEntity);

    if (result instanceof Promise) {
      result = await result;
    }

    switch (typeof result) {
      case 'number':
        update(result);
        return;

      case 'undefined':
        update();
        return;
    }

    if (result) {
      return;
    }

    update();
  });

  const onEntityOptionsChange = useMemoizedFn((newEntity: T, oldEntity: T): void => {
    const { current: currentOptions } = optionsRef;
    const { onChange } = currentOptions;

    onChange?.(newEntity, oldEntity);
  });

  useEntityRootExec(
    statuses,
    (): void => {
      const { onBind, onAdopt } = bindLifecycleEventsKey(lifecycleKey);

      store.watch(onEntityLifecycleChange);
      onBind?.(entity);
      onAdopt?.(entity);
    },
    (): void => {
      // 要使用最新的 `entity`
      const { value: currentEntity } = store;
      const { onUnbind, onDiscard } = getLifecycleEvents(lifecycleKey);

      store.unwatch(onEntityLifecycleChange);
      deleteLifecycleEvents(lifecycleKey);

      onUnbind?.(currentEntity);
      onDiscard?.(currentEntity);
    },
  );

  /**
   * 需要马上 `watch`，因为 `useEffect` 在子组件内优先执行，
   * 如果使用了 `setEntity` 则无法监控到变化
   */
  useEntityReturn(
    statuses,
    (): void => {
      store.watch(onEntityOptionsChange);
      store.watch(onEntityUpdate);
    },
    /**
     * 在变化时候，组件更新前，使用 `unwatch`
     */
    (): void => {
      store.unwatch(onEntityOptionsChange);
      store.unwatch(onEntityUpdate);
    },
    [store],
  );

  useUpdateEffect((): void => {
    onEntityUpdateEffect();
  }, [entity, onEntityUpdateEffect]);

  // 强制传入 `reducers` 参数，目的是让该 `hook` 一定在 `useReducers` 之后执行
  void reducers;
  return entity;
};
