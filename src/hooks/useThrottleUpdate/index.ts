import { ThrottleUpdator } from './types';
import { useMemoizedFn, useUpdate } from 'ahooks';
import { useRef } from 'react';

export const useThrottleUpdate = (): ThrottleUpdator => {
  const update = useUpdate();
  const prevUpdateKeyRef = useRef(-1);
  const prevUpdateTimeRef = useRef(0);

  const triggerUpdate = (): void => {
    prevUpdateTimeRef.current = Date.now();

    update();
  };

  return useMemoizedFn((wait = 0): void => {
    if (wait === 0) {
      triggerUpdate();
      return;
    }

    const { current: prevUpdateKey } = prevUpdateKeyRef;
    const { current: prevUpdateTime } = prevUpdateTimeRef;
    const time = Date.now();
    const delay = wait - (time - prevUpdateTime);

    clearTimeout(prevUpdateKey);

    if (delay <= 0) {
      triggerUpdate();
      return;
    }

    const key = setTimeout((): void => {
      triggerUpdate();
    }, delay);

    prevUpdateKeyRef.current = key as unknown as number;
  });
};
