import { LifecycleEventReducers, LifecycleEvents } from './types';
import { createUseCase, UseCase, utilsUseCase } from '@mic-rexjs/usecases';
import { RestArguments } from '@mic-rexjs/usecases/es/types';

export const lifecycleEventUseCase = createUseCase((): UseCase<LifecycleEventReducers> => {
  const map = new Map();
  const eventsList: Partial<LifecycleEvents>[] = [];
  const { createKey } = utilsUseCase();

  /**
   * 逻辑是：先存，再绑定 `key`，再通过 `key` 获取，最后清除
   */
  return (): LifecycleEventReducers => {
    const createLifecycleKey = (): React.Key => {
      return createKey();
    };

    const deleteLifecycleEvents = (key: React.Key): boolean => {
      return map.delete(key);
    };

    const bindLifecycleEventsKey = <T>(key: React.Key): Partial<LifecycleEvents<T>> => {
      const { length } = eventsList;

      if (length === 0) {
        return {};
      }

      const list = eventsList.splice(0);

      const onEvent = <TReturn>(propertyKey: keyof LifecycleEvents<T>, args: RestArguments): TReturn => {
        let returnValue = void 0 as TReturn;

        for (const events of list) {
          const { [propertyKey]: event } = events;

          if (typeof event !== 'function') {
            continue;
          }

          returnValue ??= Reflect.apply(event, null, args);
        }

        return returnValue;
      };

      const types: (keyof LifecycleEvents<T>)[] = [
        'onBind',
        'onUnbind',
        'onAdopt',
        'onDiscard',
        'onChange',
        'onUpdate',
      ];

      const entries = types.map(<K extends keyof LifecycleEvents<T>>(type: K): [K, LifecycleEvents<T>[K]] => {
        const event = <TReturn>(...args: RestArguments): TReturn => {
          return onEvent(type, args);
        };

        return [type, event];
      });

      const events = Object.fromEntries(entries);

      map.set(key, events);
      return events;
    };

    const getLifecycleEvents = <T>(key: React.Key): Partial<LifecycleEvents<T>> => {
      return map.get(key) || {};
    };

    const setLifecycleEvents = <T>(events: Partial<LifecycleEvents<T>>): void => {
      eventsList.push(events);
    };

    return {
      createLifecycleKey,
      deleteLifecycleEvents,
      setLifecycleEvents,
      getLifecycleEvents,
      bindLifecycleEventsKey,
    };
  };
});
