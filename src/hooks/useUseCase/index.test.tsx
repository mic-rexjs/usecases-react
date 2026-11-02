import { useUseCase } from '.';
import { useDepsKey } from '../useDepsKey';
import { CoreCollection, EntityWatchEvent } from './types';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import {
  AsyncEntityCallbackGenerator,
  AsyncEntityGenerator,
  EntityGenerator,
  EntityReducers,
  entityUseCase,
  Reducers,
} from '@mic-rexjs/usecases';
import { fireEvent, screen } from '@testing-library/dom';
import { act, render, renderHook } from '@testing-library/react';
import { useDeepCompareEffect, useMemoizedFn, useMount, useUpdate, useUpdateEffect } from 'ahooks';
import { Dispatch, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dependencies } from '@/types';
import { lifecycleUseCase } from '@/usecases/lifecycleUseCase';

interface TestFieldPathData {
  list?: TestFile[];

  nestedList?: TestFile[][][];

  obj?: Record<'file', Partial<TestFile>>;
}

interface TestFile {
  path: string;

  ext: string;

  size: number;
}

type TestReducers<T extends TestFile> = EntityReducers<
  T,
  {
    init<S extends T>(entity: S, newEntity: S): EntityGenerator<S, void>;

    setPath<S extends T>(entity: S, path: string): EntityGenerator<S, void>;

    readFile<S extends T>(entity: S, path: string): AsyncEntityGenerator<S, number>;

    isImage(entity: T): boolean;
  }
>;

interface MathUseCaseOptions {
  extraValue?: number;
}

type MathReducers = Reducers<{
  add(value1: number, value2: number): number;

  subtraction(value1: number, value2: number): number;
}>;

type StringReducers = EntityReducers<
  string,
  {
    add(entity: string, substring: string): string;
  }
>;

type FiledPathReducers<T extends TestFieldPathData> = EntityReducers<T, Record<never, never>>;

interface CommonProps {
  onUpdate?(): void;

  onPathChange?(path: string): void;
}

interface ParentProps extends CommonProps {
  onSetPath?(): string;

  children?: React.ReactNode;
}

interface ChildProps extends CommonProps {
  textPrefix?: string;

  onUndefinedEntity?(): void;
}

interface DataOptions<T> {
  onUpdate?<S extends T>(data: S): Promise<S>;
}

interface FileUseCaseOptions {
  pathPrefix?: string;

  onReadFile?(path: string): number;

  onPathChange?(newPath: string, oldPath: string): void;
}

interface MathParentProps extends CommonProps, MathUseCaseOptions {}

const EXT_1 = '.png';
const EXT_2 = '.jpg';
const PATH_1 = `hello${EXT_1}`;
const PATH_2 = `hello${EXT_2}`;
const PARENT_BUTTON_TEXT = 'parent button';
const CHILD_BUTTON_TEXT = 'child button';

const defaultFile: TestFile = {
  path: '',
  ext: '',
  size: 0,
};

const fileUseCase = <T extends TestFile>(options: FileUseCaseOptions = {}): TestReducers<T> => {
  const entityReducers = entityUseCase<T>();
  const { pathPrefix = '', onReadFile, onPathChange } = options;

  const init = function* <S extends T>(entity: S, newEntity = defaultFile as S): EntityGenerator<S, void> {
    yield (): S => {
      return newEntity;
    };
  };

  const setPath = function* <S extends T>(entity: S, path: string): EntityGenerator<S, void> {
    const { path: oldPath } = entity;
    const newPath = pathPrefix + path;

    yield {
      ...entity,
      path: newPath,
      ext: path.match(/\.[^.]+$/)?.[0] || '',
    };

    onPathChange?.(newPath, oldPath);
  };

  const readFile = async function* <S extends T>(entity: S, path: string): AsyncEntityGenerator<S, number> {
    const size = onReadFile?.(path) ?? 2000;

    yield* setPath(entity, path);
    await Promise.resolve(null);

    yield (oldEntity: S): S => {
      return {
        ...oldEntity,
        size,
      };
    };

    return size;
  };

  const isImage = (entity: T): boolean => {
    const { ext } = entity;

    return [EXT_1, EXT_2].includes(ext);
  };

  return { ...entityReducers, init, setPath, readFile, isImage };
};

const subtractionReducer = jest.fn((value1: number, value2: number): number => {
  return value1 - value2;
});

const mathUseCase = (options: MathUseCaseOptions = {}): MathReducers => {
  const { extraValue = 0 } = options;

  const add = (value1: number, value2: number): number => {
    return value1 + value2 + extraValue;
  };

  return { add, subtraction: subtractionReducer };
};

const fieldPathUseCase = <T extends TestFieldPathData>(): FiledPathReducers<T> => {
  return entityUseCase();
};

const Child = ({ textPrefix = '', onUpdate, onPathChange, onUndefinedEntity }: ChildProps): React.ReactElement => {
  const [file, { setPath }] = useUseCase(fileUseCase);
  const { path, ext } = file || {};

  const onClick = (): void => {
    setPath(PATH_2);
  };

  const undefinedEntity = useMemoizedFn((): void => {
    onUndefinedEntity?.();
  });

  useUpdateEffect((): void => {
    onUpdate?.();
  });

  useEffect((): void => {
    if (file === void 0) {
      undefinedEntity();
    }
  }, [file, undefinedEntity]);

  const pathChange = useMemoizedFn((): void => {
    onPathChange?.(path);
  });

  useUpdateEffect(pathChange, [path, pathChange]);

  return (
    <div>
      <main>
        child path: {path}
        <br />
        child ext: {ext}
      </main>
      <footer>
        <button onClick={onClick}>{textPrefix + CHILD_BUTTON_TEXT}</button>
      </footer>
    </div>
  );
};

const Parent = ({ children, onUpdate, onSetPath }: ParentProps): React.ReactElement => {
  const [{ path, ext }, { setPath }, Provider] = useUseCase(defaultFile, fileUseCase);

  const onClick = (): void => {
    setPath(onSetPath?.() || '');
  };

  useUpdateEffect((): void => {
    onUpdate?.();
  });

  return (
    <Provider>
      <div>
        <header>
          parent path: {path}
          <br />
          parent ext: {ext}
        </header>
        <main>{children}</main>
        <footer>
          <button onClick={onClick}>{PARENT_BUTTON_TEXT}</button>
        </footer>
      </div>
    </Provider>
  );
};

const MathParent = ({ extraValue = 0, onUpdate }: MathParentProps): React.ReactElement => {
  const { add } = useUseCase(mathUseCase, { extraValue }, [extraValue]);

  const onClick = (): void => {
    add(1, 2);
  };

  useUpdateEffect((): void => {
    onUpdate?.();
  });

  return (
    <div>
      <button onClick={onClick}>{PARENT_BUTTON_TEXT}</button>
    </div>
  );
};

const useDeepCompareUpdate = (callback: VoidFunction, deps: Dependencies): void => {
  const isFirstRef = useRef(true);
  const memoizedCallback = useMemoizedFn(callback);
  const depsKey = useDepsKey(deps);

  useEffect((): VoidFunction => {
    return (): void => {
      isFirstRef.current = false;
    };
  });

  useDeepCompareEffect((): void => {
    if (isFirstRef.current) {
      return;
    }

    memoizedCallback();
  }, [depsKey, memoizedCallback]);
};

beforeEach((): void => {
  subtractionReducer.mockClear();
});

describe('useUseCase', (): void => {
  describe('`useUseCase` should work the same as `useRootCoreCollection`', (): void => {
    test('check context type', (): void => {
      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;

      expect(Array.isArray(cores)).toBe(true);
      expect(cores).toHaveLength(3);
    });

    test('`entity` should equal `defaultFile`', (): void => {
      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;
      const [entity] = cores;

      expect(entity).toEqual(defaultFile);
    });

    test('Should return the `EntityStore.value` if root entity has not changed', (): void => {
      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: collection } = result;
      const [, { setPath }] = collection;

      act((): void => {
        setPath(PATH_1);
      });

      expect(result.current[0]).toEqual({ ...defaultFile, path: PATH_1, ext: EXT_1 });
    });

    test('Should return the root entity if root entity has changed', (): void => {
      let file = defaultFile;

      const { result, rerender } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(file, fileUseCase);
      });

      file = { ...defaultFile, path: PATH_2 };

      rerender();
      expect(result.current[0]).toEqual({ ...defaultFile, path: PATH_2 });
      // 渲染多一次，避免第二次渲染的 `entity` 没变化而取错缓存的情况
      rerender();
      expect(result.current[0]).toEqual({ ...defaultFile, path: PATH_2 });
    });

    test('Should return the root entity if root entity has changed even with entity state changed', (): void => {
      let file = defaultFile;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(file, fileUseCase);
      });

      const { current: collection } = result;
      const [, { setPath }] = collection;

      act((): void => {
        file = { ...defaultFile, path: PATH_2 };
        setPath(PATH_1);
      });

      expect(result.current[0]).toEqual({ ...defaultFile, path: PATH_2 });
    });

    test('Should support entity initializer', (): void => {
      const file = defaultFile;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase((): TestFile => {
          return file;
        }, fileUseCase);
      });

      const {
        current: [currentFile],
      } = result;

      expect(currentFile).toEqual(file);
    });

    test('Should support entity initializer with generator', (): void => {
      const file = defaultFile;
      const onChange = jest.fn();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          function* (currentFile: TestFile = defaultFile): EntityGenerator<TestFile, void> {
            yield {
              ...currentFile,
              size: 5000,
            };
          },
          fileUseCase,
          { onChange },
        );
      });

      const {
        current: [currentFile],
      } = result;

      expect(currentFile).toEqual({ ...file, size: 5000 });
      expect(onChange).toHaveBeenCalledTimes(0);
    });

    test('Should support entity initializer with async callback generator', async (): Promise<void> => {
      const file = defaultFile;
      const onChange = jest.fn();
      const onUpate = jest.fn();
      const { promise, resolve } = Promise.withResolvers<void>();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        useEffect((): void => {
          onUpate();
        });

        return useUseCase(
          function* (entity: TestFile = defaultFile): AsyncEntityCallbackGenerator<TestFile, void> {
            const newEntity1 = yield {
              ...entity,
              size: 1,
            };

            // 在异步之前，就算多次 `yield`，也不会触发 `onChange`
            yield {
              ...newEntity1,
              size: newEntity1.size + 1,
            };

            const newEntity2 = yield async (currentEntity: TestFile): Promise<TestFile> => {
              await promise;

              return {
                ...currentEntity,
                size: currentEntity.size + 1,
              };
            };

            yield {
              ...newEntity2,
              size: newEntity2.size + 1,
            };
          },
          fileUseCase,
          { onChange },
        );
      });

      const {
        current: [currentFile1],
      } = result;

      const newFile1 = { ...file, size: 2 };

      expect(currentFile1).toEqual(newFile1);
      expect(onChange).toHaveBeenCalledTimes(0);
      expect(onUpate).toHaveBeenCalledTimes(1);

      await act(async (): Promise<void> => {
        resolve();
        await promise;
      });

      const newFile2 = { ...file, size: 3 };
      const newFile3 = { ...file, size: 4 };

      expect(onChange).toHaveBeenCalledTimes(2);
      expect(onUpate).toHaveBeenCalledTimes(2);
      expect(onChange).toHaveBeenNthCalledWith(1, newFile2, newFile1);
      expect(onChange).toHaveBeenNthCalledWith(2, newFile3, newFile2);
    });

    test('Entity initializer should provide the current entity', (): void => {
      let updateIndex = 0;
      const file = defaultFile;
      const onFile = jest.fn<(currentFile: TestFile | undefined) => void>();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          (currentFile?: TestFile): TestFile => {
            onFile(currentFile);
            return currentFile ?? file;
          },
          fileUseCase,
          {},
          [updateIndex++],
        );
      });

      const {
        current: [, { setPath: setPath1 }],
      } = result;

      expect(onFile).toHaveBeenCalledTimes(1);
      expect(onFile).toHaveBeenCalledWith(void 0);

      act((): void => {
        setPath1(PATH_1);
      });

      const {
        current: [, { setPath: setPath2 }],
      } = result;

      expect(onFile).toHaveBeenCalledTimes(2);
      expect(onFile).toHaveBeenCalledWith({ ...file, ext: EXT_1, path: PATH_1 });

      act((): void => {
        setPath2(PATH_2);
      });

      expect(onFile).toHaveBeenCalledTimes(3);
      expect(onFile).toHaveBeenCalledWith({ ...file, ext: EXT_2, path: PATH_2 });
    });

    test('Do not update entity when the initializer has yielded some constant entity properties', (): void => {
      let updateIndex = 0;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          function* (): EntityGenerator<TestFile> {
            yield defaultFile;

            yield {
              path: PATH_1,
            };
          },
          fileUseCase,
          {},
          [updateIndex++],
        );
      });

      const { current: current1 } = result;
      const [entity1, { setEntity }] = current1;

      expect(entity1).toEqual({ ...defaultFile, path: PATH_1 });

      act((): void => {
        setEntity({ path: PATH_2 });
      });

      const { current: current2 } = result;
      const [entity2] = current2;

      expect(entity2).toEqual({ ...defaultFile, path: PATH_2 });
    });

    test('Should update entity when the initializer has returned some cconstant entity properties after `setEntity`', (): void => {
      let updateIndex = 0;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          function* (): EntityGenerator<TestFile> {
            yield defaultFile;

            return {
              path: PATH_1,
            };
          },
          fileUseCase,
          {},
          [updateIndex++],
        );
      });

      const { current: current1 } = result;
      const [entity1, { setEntity }] = current1;

      expect(entity1).toEqual({ ...defaultFile, path: PATH_1 });

      act((): void => {
        setEntity({ path: PATH_2 });
      });

      const { current: current2 } = result;
      const [entity2] = current2;

      expect(entity2).toEqual({ ...defaultFile, path: PATH_1 });
    });

    test('Entity property accessors should be reserved in initializer', (): void => {
      let updateIndex = 0;

      const defaultFileWithAccessors = {
        ...defaultFile,
        get text(): string {
          const { path } = this;

          return `xyz-${path}`;
        },
      };

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          function* (): EntityGenerator<TestFile> {
            yield defaultFileWithAccessors;

            yield {
              path: PATH_1,
            };
          },
          fileUseCase,
          {},
          [updateIndex++],
        );
      });

      const { current: current1 } = result;
      const [entity1, { setEntity }] = current1;

      expect(entity1).toEqual({ ...defaultFile, path: PATH_1, text: `xyz-${PATH_1}` });

      act((): void => {
        setEntity({ path: PATH_2 });
      });

      const { current: current2 } = result;
      const [entity2] = current2;

      expect(entity2).toEqual({ ...defaultFile, path: PATH_2, text: `xyz-${PATH_2}` });
    });

    test('Entity property getter should always return the same object if nothing changed after component update', (): void => {
      let updateTimes = 0;

      const data = {
        x: 1,
        get obj(): object {
          return {};
        },
      };

      const { rerender } = renderHook((): CoreCollection<typeof data, EntityReducers<typeof data>> => {
        const collection = useUseCase(data, entityUseCase<typeof data>);
        const [{ obj }] = collection;

        useMemo((): void => {
          void obj;
          updateTimes++;
        }, [obj]);

        return collection;
      });

      expect(updateTimes).toEqual(1);

      act((): void => {
        rerender();
      });

      expect(updateTimes).toEqual(1);
    });

    test('Entity property getter should always return a new object if something changed after component update', (): void => {
      let updateTimes = 0;

      const data = {
        x: 1,
        get obj(): object {
          return {};
        },
      };

      const { result } = renderHook((): CoreCollection<typeof data, EntityReducers<typeof data>> => {
        const collection = useUseCase(data, entityUseCase<typeof data>);
        const [{ obj }] = collection;

        useMemo((): void => {
          void obj;
          updateTimes++;
        }, [obj]);

        return collection;
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(updateTimes).toEqual(1);

      act((): void => {
        setEntity({ x: 2 });
      });

      expect(updateTimes).toEqual(2);
    });

    test('Entity initializer should provide the first argument with current entity when deps has change.', (): void => {
      let entityArg;
      let times = 0;
      const file = defaultFile;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          (entity: TestFile = file): TestFile => {
            const { path } = entity;

            entityArg = entity;

            return {
              ...entity,
              path: path + '1',
            };
          },
          fileUseCase,
          {},
          [times++],
        );
      });

      const { current: collection1 } = result;
      const [currentFile1, { setPath }] = collection1;

      expect(entityArg).toEqual(defaultFile);
      expect(currentFile1).toEqual({ ...defaultFile, path: '1' });

      act((): void => {
        setPath('2');
      });

      const { current: collection2 } = result;
      const [currentFile2] = collection2;

      expect(entityArg).toEqual({ ...defaultFile, path: '2' });
      expect(currentFile2).toEqual({ ...defaultFile, path: '21' });
    });

    test('`reducers` should be returned as an object', (): void => {
      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;
      const [, reducers] = cores;

      expect(typeof reducers).toBe('object');
    });

    test('`Provider` should be returned as a function', (): void => {
      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;
      const [, , Provider] = cores;

      expect(typeof Provider).toBe('function');
    });

    test('`usecase` should be called only once if deps has not provided', (): void => {
      const mockUseCase = jest.fn(fileUseCase);

      const { result, rerender } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, mockUseCase);
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      act((): void => {
        setEntity({
          ...defaultFile,
        });
      });

      rerender();
      expect(mockUseCase).toHaveBeenCalledTimes(1);
    });

    test('`usecase` should be called only once if deps has not changed', (): void => {
      const mockUseCase = jest.fn(fileUseCase);

      const { result, rerender } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, mockUseCase, {}, [1, 'x']);
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      act((): void => {
        setEntity({
          ...defaultFile,
        });
      });

      rerender();
      expect(mockUseCase).toHaveBeenCalledTimes(1);
    });

    test('`usecase` should be called if deps has changed', (): void => {
      let i = 0;
      const mockUseCase = jest.fn(fileUseCase);

      const { result, rerender } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, mockUseCase, {}, [i++, 'x']);
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      act((): void => {
        setEntity({
          ...defaultFile,
        });
      });

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      rerender();
      expect(mockUseCase).toHaveBeenCalledTimes(2);
    });

    test('after call non-generator reducer, it should not trigger update', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): ((shouldUpdate?: boolean) => void) => {
        const context = useUseCase(defaultFile, fileUseCase);
        const [, reducers] = context;
        const { isImage } = reducers;
        const update = useUpdate();

        useUpdateEffect((): void => {
          onUpdate();
        }, [context]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [context]);

        return (shouldUpdate?: boolean): void => {
          isImage();

          if (!shouldUpdate) {
            return;
          }

          update();
        };
      });

      act((): void => {
        result.current();
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current(true);
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);
    });

    test('after `yield entity`, it should trigger update', (): void => {
      const onUpdate = jest.fn();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        useUpdateEffect((): void => {
          onUpdate();
        });

        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;
      const [entity, reducers] = cores;
      const { setPath, setEntity } = reducers;

      act((): void => {
        setPath(PATH_1);
        setEntity({ size: 5000 });
      });

      expect(result.current).not.toBe(cores);
      expect(result.current[0]).not.toBe(entity);
      expect(result.current[1]).not.toBe(reducers);
      expect(result.current[1].setPath).not.toBe(setPath);

      expect(result.current[0]).toEqual({
        ...defaultFile,
        path: PATH_1,
        ext: EXT_1,
        size: 5000,
      });

      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    test('after `yield entity` on async mode, it should trigger update', async (): Promise<void> => {
      const onUpdate = jest.fn();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        useUpdateEffect((): void => {
          onUpdate();
        });

        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;
      const [entity, reducers] = cores;
      const { readFile } = reducers;

      const promise = act((): Promise<number> => {
        return readFile(PATH_1);
      });

      expect(result.current).toBe(cores);
      expect(result.current).toEqual(cores);
      expect(onUpdate).toHaveBeenCalledTimes(0);

      await promise;

      expect(result.current[0]).not.toBe(entity);
      expect(result.current[1]).not.toBe(reducers);
      expect(result.current[1].readFile).not.toBe(readFile);
      expect(result.current[0].path).toBe(PATH_1);
      expect(result.current[0].ext).toBe(EXT_1);
      expect(result.current[0].size).toBe(2000);
      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    test('after `yield entity` callbacks, it should trigger update', (): void => {
      const onUpdate = jest.fn();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        useUpdateEffect((): void => {
          onUpdate();
        });

        return useUseCase(defaultFile, fileUseCase);
      });

      const { current: cores } = result;
      const [, reducers] = cores;
      const { init } = reducers;

      act((): void => {
        init({ ...defaultFile, size: 5000 });
      });

      expect(result.current[0].size).toBe(5000);
      expect(result.current[1]).not.toBe(reducers);
      expect(result.current[1].init).not.toBe(init);
      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    test('reducer call should be cached if component is at rendering phase', (): void => {
      const buttonText = 'button';

      const addReducer = jest.fn((entity: string, substring: string): string => {
        return entity + substring;
      });

      const stringUseCase = (): StringReducers => {
        const entityReducers = entityUseCase<string>();

        return {
          ...entityReducers,
          add: addReducer,
        };
      };

      const CacheTestComponent = (): React.ReactElement => {
        const [, { add }] = useUseCase('', stringUseCase);
        const update = useUpdate();

        const onClick = (): void => {
          update();
        };

        add('x');

        return <button onClick={onClick}>{buttonText}</button>;
      };

      render(<CacheTestComponent />);

      expect(addReducer).toHaveBeenCalledTimes(1);
      expect(addReducer).toHaveBeenCalledWith('', 'x');
      expect(addReducer).toHaveReturnedWith('x');

      fireEvent.click(screen.getByText(buttonText));
      expect(addReducer).toHaveBeenCalledTimes(1);
    });

    test('reducer call should not be cached if component is not at rendering phase', (): void => {
      const buttonText = 'button';

      const addReducer = jest.fn((entity: string, substring: string): string => {
        return entity + substring;
      });

      const stringUseCase = (): StringReducers => {
        const entityReducers = entityUseCase<string>();

        return {
          ...entityReducers,
          add: addReducer,
        };
      };

      const CacheTestComponent = (): React.ReactElement => {
        const [, { add }] = useUseCase('', stringUseCase);

        const onClick = (): void => {
          add('x');
        };

        useMount((): void => {
          add('x');
          add('x');
        });

        return <button onClick={onClick}>{buttonText}</button>;
      };

      render(<CacheTestComponent />);

      expect(addReducer).toHaveBeenCalledTimes(2);
      expect(addReducer).toHaveBeenNthCalledWith(1, '', 'x');
      expect(addReducer).toHaveBeenNthCalledWith(2, '', 'x');

      fireEvent.click(screen.getByText(buttonText));
      expect(addReducer).toHaveBeenCalledTimes(3);
      expect(addReducer).toHaveBeenNthCalledWith(3, '', 'x');
    });

    test('reducer call should not be cached if entity or parameters have changed', (): void => {
      let count = 0;
      let addedText = 'x';
      const setButtonText = 'button';
      const updateButtonText = 'update';

      const addReducer = jest.fn((entity: string, substring: string): string => {
        return entity + substring;
      });

      const stringUseCase = (): StringReducers => {
        const entityReducers = entityUseCase<string>();

        return {
          ...entityReducers,
          add: addReducer,
        };
      };

      const CacheTestComponent = (): React.ReactElement => {
        const [, { add, setEntity }] = useUseCase('', stringUseCase);
        const update = useUpdate();

        add(addedText);

        const onSet = (): void => {
          setEntity(`${count++}`);
        };

        const onUpdate = (): void => {
          update();
        };

        return (
          <div>
            <button onClick={onSet}>{setButtonText}</button>
            <button onClick={onUpdate}>{updateButtonText}</button>
          </div>
        );
      };

      render(<CacheTestComponent />);

      expect(addReducer).toHaveBeenCalledTimes(1);
      expect(addReducer).toHaveBeenCalledWith('', 'x');

      fireEvent.click(screen.getByText(setButtonText));
      expect(addReducer).toHaveBeenCalledTimes(2);
      expect(addReducer).toHaveBeenCalledWith('0', 'x');
      expect(addReducer).toHaveReturnedWith('0x');

      addedText = 'y';
      fireEvent.click(screen.getByText(updateButtonText));
      expect(addReducer).toHaveBeenCalledTimes(3);
      expect(addReducer).toHaveBeenCalledWith('0', 'y');
      expect(addReducer).toHaveReturnedWith('0y');

      fireEvent.click(screen.getByText(updateButtonText));
      expect(addReducer).toHaveBeenCalledTimes(3);
    });

    test('`options.onChange` should be triggered when entity has changed', (): void => {
      const onChange = jest.fn<(newEntity: TestFile, oldEntity: TestFile) => void>();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase, { onChange });
      });

      const { current: cores } = result;
      const [, reducers] = cores;
      const { setPath } = reducers;

      expect(onChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setPath(PATH_1);
      });

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenLastCalledWith({ ...defaultFile, path: PATH_1, ext: EXT_1 }, defaultFile);
    });

    test('`options.onChange` should always trigger the latest one', (): void => {
      const onChange1 = jest.fn<(newEntity: TestFile, oldEntity: TestFile) => void>();
      const onChange2 = jest.fn<(newEntity: TestFile, oldEntity: TestFile) => void>();
      let onChange = onChange1;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase, { onChange }, []);
      });

      const { current: cores } = result;
      const [, reducers] = cores;
      const { setPath } = reducers;

      expect(onChange1).toHaveBeenCalledTimes(0);

      act((): void => {
        setPath(PATH_1);

        onChange = onChange2;
      });

      expect(onChange2).toHaveBeenCalledTimes(0);
      expect(onChange1).toHaveBeenCalledTimes(1);
      expect(onChange1).toHaveBeenLastCalledWith({ ...defaultFile, path: PATH_1, ext: EXT_1 }, defaultFile);

      act((): void => {
        setPath(PATH_2);
      });

      expect(onChange1).toHaveBeenCalledTimes(1);
      expect(onChange2).toHaveBeenCalledTimes(1);

      expect(onChange2).toHaveBeenLastCalledWith(
        { ...defaultFile, path: PATH_2, ext: EXT_2 },
        { ...defaultFile, path: PATH_1, ext: EXT_1 },
      );
    });

    test('`options.options` should override rest options', (): void => {
      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase, {
          pathPrefix: 'xyz/',
          options: { pathPrefix: '123/' },
        });
      });

      const { current: cores } = result;
      const [{ path }, reducers] = cores;
      const { setPath } = reducers;

      expect(path).toBe('');

      act((): void => {
        setPath(PATH_1);
      });

      expect(result.current[0].path).toBe('123/' + PATH_1);
    });

    test('Option functions: use `T` (not `S`) when `S extends T`', (): void => {
      const testUseCase = <T extends TestFile>(options: DataOptions<T> = {}): EntityReducers<T> => {
        const entityReducers = entityUseCase();

        void options;
        return { ...entityReducers };
      };

      renderHook((): void => {
        useUseCase(defaultFile, testUseCase, {
          onUpdate(data: TestFile): Promise<TestFile> {
            void data;
            return Promise.reject();
          },
        });
      });

      // 这个测试仅仅是为了确保类型不会报错，不验证实际逻辑
      expect(1).toBe(1);
    });

    test('when `options` has changed, it should not trigger update', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): Dispatch<string> => {
        const [pathPrefix, setPathPrefix] = useState('user/');
        const context = useUseCase(defaultFile, fileUseCase, { pathPrefix });

        useUpdateEffect((): void => {
          onUpdate();
        }, [context]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [context]);

        return setPathPrefix;
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current('my/');
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);
    });

    test('when `deps` has changed, it should trigger update', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): Dispatch<string> => {
        const [pathPrefix, setPathPrefix] = useState('user/');
        const context = useUseCase(defaultFile, fileUseCase, { pathPrefix }, [pathPrefix]);

        useUpdateEffect((): void => {
          onUpdate();
        }, [context]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [context]);

        return setPathPrefix;
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current('my/');
      });

      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(onDeepUpdate).toHaveBeenCalledTimes(1);
    });

    test('empty `deps` should not trigger update', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): Dispatch<string> => {
        const [pathPrefix, setPathPrefix] = useState('user/');
        const context = useUseCase(defaultFile, fileUseCase, { pathPrefix }, []);

        useUpdateEffect((): void => {
          onUpdate();
        }, [context]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [context]);

        return setPathPrefix;
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current('my/');
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);
    });

    test(`should call latest functions of usecase options even deps has not change`, (): void => {
      const onPathChange1 = jest.fn();
      const onPathChange2 = jest.fn();
      let onPathChange = onPathChange1;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase, { onPathChange });
      });

      const { current: context } = result;
      const [, { setPath }] = context;

      act((): void => {
        setPath(PATH_1);

        onPathChange = onPathChange2;
      });

      expect(onPathChange1).toHaveBeenCalledTimes(1);
      expect(onPathChange2).toHaveBeenCalledTimes(0);

      expect(onPathChange1).toHaveBeenLastCalledWith(PATH_1, '');

      act((): void => {
        setPath(PATH_2);
      });

      expect(onPathChange1).toHaveBeenCalledTimes(1);
      expect(onPathChange2).toHaveBeenCalledTimes(1);

      expect(onPathChange2).toHaveBeenLastCalledWith(PATH_2, PATH_1);
    });

    test('`options.watch` should be triggered after entity changed', (): void => {
      const onPathChange = jest.fn<(event: EntityWatchEvent<TestFile, string>) => void>();
      const onSizeChange = jest.fn();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase, {
          watch: {
            path: onPathChange,
            size: onSizeChange,
          },
        });
      });

      const { current: cores } = result;
      const [, { setPath }] = cores;

      expect(onPathChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setPath(PATH_1);
      });

      expect(onPathChange).toHaveBeenCalledTimes(1);
      expect(onSizeChange).toHaveBeenCalledTimes(0);

      expect(onPathChange).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, path: PATH_1, ext: EXT_1 },
        oldEntity: defaultFile,
        newValue: PATH_1,
        oldValue: '',
      });
    });

    test('`options.watch` should be triggered after update entity by entity initializer', (): void => {
      const onPathChange = jest.fn<(event: EntityWatchEvent<TestFile, string>) => void>();

      const { rerender } = renderHook((path: string = ''): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(
          (currentFile = defaultFile): TestFile => {
            return {
              ...currentFile,
              path,
            };
          },
          fileUseCase,
          {
            watch: {
              path: onPathChange,
            },
          },
          [path],
        );
      });

      expect(onPathChange).toHaveBeenCalledTimes(0);

      act((): void => {
        rerender(PATH_1);
      });

      expect(onPathChange).toHaveBeenCalledTimes(1);

      expect(onPathChange).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, path: PATH_1 },
        oldEntity: defaultFile,
        newValue: PATH_1,
        oldValue: '',
      });

      act((): void => {
        rerender(PATH_2);
      });

      expect(onPathChange).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, path: PATH_2 },
        oldEntity: { ...defaultFile, path: PATH_1 },
        newValue: PATH_2,
        oldValue: PATH_1,
      });
    });

    test('`options.watch` should be triggered after update entity by entity initializer at child component', (): void => {
      const onPathChange = jest.fn<(event: EntityWatchEvent<TestFile, string>) => void>();

      const TestChild = (): React.ReactElement => {
        useUseCase(fileUseCase, {
          watch: {
            path: onPathChange,
          },
        });

        return <Fragment />;
      };

      const TestParent = ({ file }: Record<'file', TestFile>): React.ReactElement => {
        const { path } = file;

        const [, , Provider] = useUseCase(
          (currentFile = defaultFile): TestFile => {
            return {
              ...currentFile,
              path,
            };
          },
          fileUseCase,
          {},
          [path],
        );

        return (
          <Provider>
            <TestChild />
          </Provider>
        );
      };

      const { rerender } = render(<TestParent file={{ ...defaultFile }} />);

      expect(onPathChange).toHaveBeenCalledTimes(0);

      act((): void => {
        rerender(<TestParent file={{ ...defaultFile, path: PATH_1 }} />);
      });

      expect(onPathChange).toHaveBeenCalledTimes(1);

      expect(onPathChange).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, path: PATH_1 },
        oldEntity: defaultFile,
        newValue: PATH_1,
        oldValue: '',
      });

      act((): void => {
        rerender(<TestParent file={{ ...defaultFile, path: PATH_2 }} />);
      });

      expect(onPathChange).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, path: PATH_2 },
        oldEntity: { ...defaultFile, path: PATH_1 },
        newValue: PATH_2,
        oldValue: PATH_1,
      });
    });

    test('`options.watch` should trigger the latest one', (): void => {
      const onPathChange1 = jest.fn();
      const onPathChange2 = jest.fn();
      let onPathChange = onPathChange1;

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        return useUseCase(defaultFile, fileUseCase, {
          watch: {
            path: onPathChange,
          },
        });
      });

      const { current: cores } = result;
      const [, { setPath, setEntity }] = cores;

      expect(onPathChange1).toHaveBeenCalledTimes(0);

      act((): void => {
        setPath(PATH_1);
        setEntity({ size: 5000 });

        onPathChange = onPathChange2;
      });

      expect(onPathChange1).toHaveBeenCalledTimes(1);

      expect(onPathChange1).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, path: PATH_1, ext: EXT_1 },
        oldEntity: defaultFile,
        newValue: PATH_1,
        oldValue: '',
      });

      act((): void => {
        setPath('');
      });

      expect(onPathChange1).toHaveBeenCalledTimes(1);
      expect(onPathChange2).toHaveBeenCalledTimes(1);

      expect(onPathChange2).toHaveBeenLastCalledWith({
        fieldPaths: ['path'],
        newEntity: { ...defaultFile, size: 5000 },
        oldEntity: { ...defaultFile, path: PATH_1, ext: EXT_1, size: 5000 },
        newValue: '',
        oldValue: PATH_1,
      });
    });

    test('`options.watch` should work with array field path of array', (): void => {
      const initialData: TestFieldPathData = {};
      const onExtChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData, string | undefined>) => void>();
      const onSizeChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData, number | undefined>) => void>();

      const { result } = renderHook((): CoreCollection<TestFieldPathData, FiledPathReducers<TestFieldPathData>> => {
        return useUseCase(initialData, fieldPathUseCase, {
          watch: {
            'list.ext': onExtChange,
            'list.size': onSizeChange,
          },
        });
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      act((): void => {
        setEntity({ list: [defaultFile] });
      });

      expect(onExtChange).toHaveBeenCalledTimes(1);
      expect(onSizeChange).toHaveBeenCalledTimes(1);

      expect(onExtChange).toHaveBeenCalledWith({
        fieldPaths: ['list', '0', 'ext'],
        newEntity: { list: [defaultFile] },
        oldEntity: {},
        newValue: '',
        oldValue: void 0,
      });

      expect(onSizeChange).toHaveBeenCalledWith({
        fieldPaths: ['list', '0', 'size'],
        newEntity: { list: [defaultFile] },
        oldEntity: {},
        newValue: 0,
        oldValue: void 0,
      });

      act((): void => {
        setEntity({ list: [{ ...defaultFile, ext: EXT_1 }] });
      });

      expect(onExtChange).toHaveBeenCalledTimes(2);
      expect(onSizeChange).toHaveBeenCalledTimes(1);

      expect(onExtChange).toHaveBeenCalledWith({
        fieldPaths: ['list', '0', 'ext'],
        newEntity: { list: [{ ...defaultFile, ext: EXT_1 }] },
        oldEntity: { list: [defaultFile] },
        newValue: EXT_1,
        oldValue: '',
      });

      act((): void => {
        setEntity({
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
        });
      });

      expect(onExtChange).toHaveBeenCalledTimes(3);
      expect(onSizeChange).toHaveBeenCalledTimes(2);

      expect(onExtChange).toHaveBeenCalledWith({
        fieldPaths: ['list', '1', 'ext'],
        newEntity: {
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
        },
        oldEntity: { list: [{ ...defaultFile, ext: EXT_1 }] },
        newValue: EXT_2,
        oldValue: void 0,
      });

      expect(onSizeChange).toHaveBeenCalledWith({
        fieldPaths: ['list', '1', 'size'],
        newEntity: {
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
        },
        oldEntity: { list: [{ ...defaultFile, ext: EXT_1 }] },
        newValue: 0,
        oldValue: void 0,
      });

      act((): void => {
        setEntity({
          nestedList: [],
        });
      });

      expect(onExtChange).toHaveBeenCalledTimes(3);
      expect(onSizeChange).toHaveBeenCalledTimes(2);

      act((): void => {
        setEntity((): TestFieldPathData => {
          return {
            list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
          };
        });
      });

      expect(onExtChange).toHaveBeenCalledTimes(6);
      expect(onSizeChange).toHaveBeenCalledTimes(3);

      expect(onExtChange).toHaveBeenNthCalledWith(4, {
        fieldPaths: ['list', '0', 'ext'],
        newEntity: {
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
          nestedList: [],
        },
        oldEntity: {
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
          nestedList: [],
        },
        newValue: EXT_2,
        oldValue: EXT_1,
      });

      expect(onExtChange).toHaveBeenNthCalledWith(5, {
        fieldPaths: ['list', '1', 'ext'],
        newEntity: {
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
          nestedList: [],
        },
        oldEntity: {
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
          nestedList: [],
        },
        newValue: EXT_1,
        oldValue: EXT_2,
      });

      expect(onExtChange).toHaveBeenNthCalledWith(6, {
        fieldPaths: ['list', '2', 'ext'],
        newEntity: {
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
          nestedList: [],
        },
        oldEntity: {
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
          nestedList: [],
        },
        newValue: '',
        oldValue: void 0,
      });

      expect(onSizeChange).toHaveBeenCalledWith({
        fieldPaths: ['list', '2', 'size'],
        newEntity: {
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
          nestedList: [],
        },
        oldEntity: {
          list: [
            { ...defaultFile, ext: EXT_1 },
            { ...defaultFile, ext: EXT_2 },
          ],
          nestedList: [],
        },
        newValue: 0,
        oldValue: void 0,
      });

      act((): void => {
        setEntity((): TestFieldPathData => {
          return {
            list: [],
          };
        });
      });

      expect(onExtChange).toHaveBeenCalledTimes(9);
      expect(onSizeChange).toHaveBeenCalledTimes(6);

      const newEntity1 = {
        list: [],
        nestedList: [],
      };

      expect(onExtChange).toHaveBeenNthCalledWith(7, {
        fieldPaths: ['list', '0', 'ext'],
        newEntity: newEntity1,
        oldEntity: {
          ...newEntity1,
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
        },
        newValue: void 0,
        oldValue: EXT_2,
      });

      expect(onExtChange).toHaveBeenNthCalledWith(8, {
        fieldPaths: ['list', '1', 'ext'],
        newEntity: newEntity1,
        oldEntity: {
          ...newEntity1,
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
        },
        newValue: void 0,
        oldValue: EXT_1,
      });

      expect(onExtChange).toHaveBeenNthCalledWith(9, {
        fieldPaths: ['list', '2', 'ext'],
        newEntity: newEntity1,
        oldEntity: {
          ...newEntity1,
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
        },
        newValue: void 0,
        oldValue: '',
      });

      expect(onSizeChange).toHaveBeenNthCalledWith(4, {
        fieldPaths: ['list', '0', 'size'],
        newEntity: newEntity1,
        oldEntity: {
          ...newEntity1,
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
        },
        newValue: void 0,
        oldValue: 0,
      });

      expect(onSizeChange).toHaveBeenNthCalledWith(5, {
        fieldPaths: ['list', '1', 'size'],
        newEntity: newEntity1,
        oldEntity: {
          ...newEntity1,
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
        },
        newValue: void 0,
        oldValue: 0,
      });

      expect(onSizeChange).toHaveBeenNthCalledWith(6, {
        fieldPaths: ['list', '2', 'size'],
        newEntity: newEntity1,
        oldEntity: {
          ...newEntity1,
          list: [{ ...defaultFile, ext: EXT_2 }, { ...defaultFile, ext: EXT_1 }, defaultFile],
        },
        newValue: void 0,
        oldValue: 0,
      });
    });

    test('`options.watch` should work with field path of array length', (): void => {
      const defaultList: TestFieldPathData[] = [];
      const onEntityLengthChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData[], number>) => void>();
      const onListLengthChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData[], number | undefined>) => void>();

      const lengthUseCase = (): EntityReducers<TestFieldPathData[]> => {
        return entityUseCase();
      };

      const { result } = renderHook((): CoreCollection<TestFieldPathData[], EntityReducers<TestFieldPathData[]>> => {
        return useUseCase(defaultList, lengthUseCase, {
          watch: {
            length: onEntityLengthChange,
            'list.length': onListLengthChange,
          },
        });
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      expect(onEntityLengthChange).toHaveBeenCalledTimes(0);
      expect(onListLengthChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity([{ list: [defaultFile, defaultFile] }]);
      });

      expect(onEntityLengthChange).toHaveBeenCalledTimes(1);
      expect(onListLengthChange).toHaveBeenCalledTimes(1);

      expect(onEntityLengthChange).toHaveBeenCalledWith({
        fieldPaths: ['length'],
        newEntity: [{ list: [defaultFile, defaultFile] }],
        oldEntity: [],
        newValue: 1,
        oldValue: 0,
      });

      expect(onListLengthChange).toHaveBeenCalledWith({
        fieldPaths: ['0', 'list', 'length'],
        newEntity: [{ list: [defaultFile, defaultFile] }],
        oldEntity: [],
        newValue: 2,
        oldValue: void 0,
      });
    });

    test('`options.watch` should work with field path of nested array', (): void => {
      const initialData: TestFieldPathData = {};
      const onChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData, number | undefined>) => void>();

      const { result } = renderHook((): CoreCollection<TestFieldPathData, EntityReducers<TestFieldPathData>> => {
        return useUseCase(initialData, fieldPathUseCase, {
          watch: {
            'nestedList.size': onChange,
          },
        });
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      expect(onChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity({ nestedList: [[[defaultFile]]] });
      });

      expect(onChange).toHaveBeenCalledTimes(1);

      expect(onChange).toHaveBeenCalledWith({
        fieldPaths: ['nestedList', '0', '0', '0', 'size'],
        newEntity: { nestedList: [[[defaultFile]]] },
        oldEntity: {},
        newValue: 0,
        oldValue: void 0,
      });

      act((): void => {
        setEntity({
          nestedList: [
            [
              [
                { ...defaultFile, size: 100 },
                { ...defaultFile, size: 200 },
              ],
            ],
            [[{ ...defaultFile, size: 300 }]],
          ],
        });
      });

      expect(onChange).toHaveBeenCalledTimes(4);

      expect(onChange).toHaveBeenNthCalledWith(2, {
        fieldPaths: ['nestedList', '0', '0', '0', 'size'],
        newEntity: {
          nestedList: [
            [
              [
                { ...defaultFile, size: 100 },
                { ...defaultFile, size: 200 },
              ],
            ],
            [[{ ...defaultFile, size: 300 }]],
          ],
        },
        oldEntity: { nestedList: [[[defaultFile]]] },
        newValue: 100,
        oldValue: 0,
      });

      expect(onChange).toHaveBeenNthCalledWith(3, {
        fieldPaths: ['nestedList', '0', '0', '1', 'size'],
        newEntity: {
          nestedList: [
            [
              [
                { ...defaultFile, size: 100 },
                { ...defaultFile, size: 200 },
              ],
            ],
            [[{ ...defaultFile, size: 300 }]],
          ],
        },
        oldEntity: { nestedList: [[[defaultFile]]] },
        newValue: 200,
        oldValue: void 0,
      });

      expect(onChange).toHaveBeenNthCalledWith(4, {
        fieldPaths: ['nestedList', '1', '0', '0', 'size'],
        newEntity: {
          nestedList: [
            [
              [
                { ...defaultFile, size: 100 },
                { ...defaultFile, size: 200 },
              ],
            ],
            [[{ ...defaultFile, size: 300 }]],
          ],
        },
        oldEntity: { nestedList: [[[defaultFile]]] },
        newValue: 300,
        oldValue: void 0,
      });
    });

    test('`options.watch` should work with field path of object', (): void => {
      const initialData: TestFieldPathData = {};
      const onExtChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData, string | undefined>) => void>();
      const onSizeChange = jest.fn<(event: EntityWatchEvent<TestFieldPathData, number | undefined>) => void>();

      const { result } = renderHook((): CoreCollection<TestFieldPathData, EntityReducers<TestFieldPathData>> => {
        return useUseCase(initialData, fieldPathUseCase, {
          watch: {
            'obj.file.ext': onExtChange,
            'obj.file.size': onSizeChange,
          },
        });
      });

      const { current: cores } = result;
      const [, { setEntity }] = cores;

      expect(onExtChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity({
          obj: {
            file: {
              ext: EXT_1,
            },
          },
        });
      });

      expect(onExtChange).toHaveBeenCalledTimes(1);
      expect(onSizeChange).toHaveBeenCalledTimes(0);

      expect(onExtChange).toHaveBeenCalledWith({
        fieldPaths: ['obj', 'file', 'ext'],
        newEntity: {
          obj: {
            file: {
              ext: EXT_1,
            },
          },
        },
        oldEntity: {},
        newValue: EXT_1,
        oldValue: void 0,
      });

      act((): void => {
        setEntity((): TestFieldPathData => {
          return {
            obj: {
              file: {},
            },
          };
        });
      });

      expect(onExtChange).toHaveBeenCalledTimes(2);
      expect(onSizeChange).toHaveBeenCalledTimes(0);

      expect(onExtChange).toHaveBeenCalledWith({
        fieldPaths: ['obj', 'file', 'ext'],
        newEntity: {
          obj: { file: {} },
        },
        oldEntity: {
          obj: {
            file: {
              ext: EXT_1,
            },
          },
        },
        newValue: void 0,
        oldValue: EXT_1,
      });
    });

    test.only('`options.watch` should not trigger when entity changes between render and effect phase', async (): Promise<void> => {
      let currentPath = '';
      let currentSetPath = (path: string): void => {
        void path;
      };

      const onPathChange = jest.fn<(path: string) => void>();

      const { result } = renderHook((): CoreCollection<TestFile, TestReducers<TestFile>> => {
        const cp = currentPath;

        const onEffect = useMemoizedFn((): void => {
          if (cp !== PATH_1) {
            return;
          }

          currentSetPath(PATH_2);
        });

        /**
         * 这里一定要在 `useUseCase` 前面，因为 `jest` 的测试环境，`useEffect` 会在 `setTimeout(fn, 0)` 之前执行，
         * 也就是 `useEffect` 不会存在异步的情况，但实际环境却存在 `useEffect` 是异步的情况，
         * 比如在 `render` 阶段与 `useEffect` 阶段之间，`touchmove` 等事件会触发修改状态。
         *
         * 所以，我们在 `useUseCase` 之前使用 `useUpdateEffect`,
         * 来模拟在 `useUseCase` 的 `render` 阶段与 `useEffect` 阶段之间运行的异步。
         */
        useUpdateEffect((): void => {
          if (cp !== PATH_1) {
            return;
          }

          onEffect();
        }, [cp, onEffect]);

        const core = useUseCase(defaultFile, fileUseCase, {
          watch: {
            path({ newValue }: EntityWatchEvent<TestFile, string>): void {
              currentPath = newValue;
              onPathChange(newValue);
            },
          },
        });

        return core;
      });

      const { current } = result;
      const [, { setPath }] = current;

      currentSetPath = setPath;

      act((): void => {
        setPath(PATH_1);
      });

      expect(onPathChange).toHaveBeenCalledTimes(2);
    });

    test('multiple `Provider` should work', (): void => {
      const onNumberMount = jest.fn();
      const onStringMount = jest.fn();
      const onBooleanMount = jest.fn();

      const numberUseCase = (): EntityReducers<number> => {
        return entityUseCase();
      };

      const stringUseCase = (): EntityReducers<string> => {
        return entityUseCase();
      };

      const booleanUseCase = (): EntityReducers<boolean> => {
        return entityUseCase();
      };

      const TestChildComponent = (): null => {
        const [numberValue] = useUseCase(numberUseCase);
        const [stringValue] = useUseCase(stringUseCase);
        const [booleanValue] = useUseCase(booleanUseCase);

        useMount((): void => {
          onNumberMount(numberValue);
          onStringMount(stringValue);
          onBooleanMount(booleanValue);
        });

        return null;
      };

      const TestParentComponent = (): React.ReactElement => {
        const [, , NumberProvider] = useUseCase(11, numberUseCase);
        const [, , StringProvider] = useUseCase('hello', stringUseCase);
        const [, , BooleanProvider] = useUseCase(true, booleanUseCase);

        return (
          <NumberProvider with={[StringProvider, BooleanProvider]}>
            <TestChildComponent />
          </NumberProvider>
        );
      };

      render(<TestParentComponent />);

      expect(onNumberMount).toHaveBeenCalledWith(11);
      expect(onStringMount).toHaveBeenCalledWith('hello');
      expect(onBooleanMount).toHaveBeenCalledWith(true);
    });

    test('Lifecycle `onBind` event should be called when component mount', (): void => {
      const onBind = jest.fn((entity: number): void => {
        void entity;
      });

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onBind,
        });

        return {
          ...entityReducers,
        };
      };

      renderHook((): void => {
        const [, { setEntity }] = useUseCase(5, testUseCase);

        useMount((): void => {
          setEntity(100);
        });
      });

      expect(onBind).toHaveBeenCalledTimes(1);
      expect(onBind).toHaveBeenCalledWith(5);
    });

    test('Lifecycle `onChange` event should be called when entity change', (): void => {
      const onChange = jest.fn((newEntity: number, oldEntity: number): void => {
        void newEntity;
        void oldEntity;
      });

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onChange,
        });

        return {
          ...entityReducers,
        };
      };

      const { result } = renderHook((): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
        return useUseCase(5, testUseCase);
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity(100);
      });

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(100, 5);
    });

    test('Lifecycle `onChange` event should support returning a boolean to control whether the component updates', (): void => {
      let i = 0;

      const onChange = jest.fn((newEntity: number, oldEntity: number): boolean => {
        void newEntity;
        void oldEntity;
        return i++ === 0;
      });

      const onRenderHook = jest.fn();

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onChange,
        });

        return {
          ...entityReducers,
        };
      };

      const { result } = renderHook((): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
        const core = useUseCase(5, testUseCase);
        const [value] = core;

        onRenderHook(value);
        return core;
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onRenderHook).toHaveBeenCalledTimes(1);
      expect(onRenderHook).toHaveBeenLastCalledWith(5);

      act((): void => {
        setEntity(100);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(1);

      act((): void => {
        setEntity(200);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(2);
      expect(onRenderHook).toHaveBeenLastCalledWith(200);
    });

    test('Lifecycle `onChange` event should support returning a Promise<boolean> to control whether the component updates', async (): Promise<void> => {
      let i = 0;
      let promise: Promise<boolean> | null = null;

      const onChange = jest.fn((newEntity: number, oldEntity: number): Promise<boolean> => {
        void newEntity;
        void oldEntity;

        promise = new Promise((res): void => {
          setTimeout((): void => {
            res(i++ === 0);
          }, 500);
        });

        return promise;
      });

      const onRenderHook = jest.fn();

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onChange,
        });

        return {
          ...entityReducers,
        };
      };

      const { result } = renderHook((): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
        const core = useUseCase(5, testUseCase);
        const [value] = core;

        onRenderHook(value);
        return core;
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onRenderHook).toHaveBeenCalledTimes(1);
      expect(onRenderHook).toHaveBeenLastCalledWith(5);

      act((): void => {
        setEntity(100);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(1);

      await act(async (): Promise<void> => {
        await Promise.resolve(promise);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(1);

      act((): void => {
        setEntity(200);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(1);

      await act(async (): Promise<void> => {
        await Promise.resolve(promise);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(2);
      expect(onRenderHook).toHaveBeenLastCalledWith(200);
    });

    test('Lifecycle `onChange` event should support returning a number to control whether the component updates', async (): Promise<void> => {
      const onChange = jest.fn((newEntity: number, oldEntity: number): number => {
        void newEntity;
        void oldEntity;
        return 500;
      });

      const onRenderHook = jest.fn();

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onChange,
        });

        return {
          ...entityReducers,
        };
      };

      const { result } = renderHook((): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
        const core = useUseCase(5, testUseCase);
        const [value] = core;

        onRenderHook(value);
        return core;
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onRenderHook).toHaveBeenCalledTimes(1);
      expect(onRenderHook).toHaveBeenLastCalledWith(5);

      act((): void => {
        setEntity(100);
      });

      expect(onRenderHook).toHaveBeenCalledTimes(2);
      expect(onRenderHook).toHaveBeenLastCalledWith(100);

      await act((): Promise<void> => {
        return new Promise((res): void => {
          setEntity(200);
          setTimeout(res, 100);
        });
      });

      expect(onRenderHook).toHaveBeenCalledTimes(2);

      await act((): Promise<void> => {
        return new Promise((res): void => {
          setEntity(300);
          setTimeout(res, 100);
        });
      });

      expect(onRenderHook).toHaveBeenCalledTimes(2);

      await act((): Promise<void> => {
        return new Promise((res): void => {
          setTimeout(res, 500);
        });
      });

      expect(onRenderHook).toHaveBeenCalledTimes(3);
      expect(onRenderHook).toHaveBeenLastCalledWith(300);
    });

    test('Lifecycle `onUpdate` event should be called when entity change', (): void => {
      const onUpdate = jest.fn((newEntity: number, oldEntity: number): void => {
        void newEntity;
        void oldEntity;
      });

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onUpdate,
        });

        return {
          ...entityReducers,
        };
      };

      const { result } = renderHook((): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
        return useUseCase(5, testUseCase);
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity(100);
      });

      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(onUpdate).toHaveBeenCalledWith(100, 5);
    });

    test('Lifecycle `onUnbind` event should be called when component unmount', (): void => {
      const onUnbind = jest.fn((entity: number): void => {
        void entity;
      });

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onUnbind,
        });

        return {
          ...entityReducers,
        };
      };

      const { unmount } = renderHook((): void => {
        const [, { setEntity }] = useUseCase(5, testUseCase);

        useMount((): void => {
          setEntity(100);
        });
      });

      expect(onUnbind).toHaveBeenCalledTimes(0);

      unmount();

      expect(onUnbind).toHaveBeenCalledTimes(1);
      expect(onUnbind).toHaveBeenCalledWith(100);
    });

    test('Lifecycle `onAdopt` event should be called when entity change', (): void => {
      const onAdopt = jest.fn((newEntity: number, oldeEntity?: number): void => {
        void newEntity;
        void oldeEntity;
      });

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onAdopt,
        });

        return {
          ...entityReducers,
        };
      };

      const { result } = renderHook((): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
        return useUseCase(5, testUseCase);
      });

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onAdopt).toHaveBeenCalledTimes(1);
      expect(onAdopt).toHaveBeenCalledWith(5);

      act((): void => {
        setEntity(100);
      });

      expect(onAdopt).toHaveBeenCalledTimes(2);
      expect(onAdopt).toHaveBeenCalledWith(100, 5);
    });

    test('Lifecycle `onDiscard` event should be called when component unmount', (): void => {
      const onDiscard = jest.fn((entity: number): void => {
        void entity;
      });

      const testUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onDiscard,
        });

        return {
          ...entityReducers,
        };
      };

      const { result, unmount } = renderHook(
        (): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
          return useUseCase(5, testUseCase);
        },
      );

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onDiscard).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity(100);
      });

      expect(onDiscard).toHaveBeenCalledTimes(1);
      expect(onDiscard).toHaveBeenCalledWith(5);

      unmount();

      expect(onDiscard).toHaveBeenCalledTimes(2);
      expect(onDiscard).toHaveBeenCalledWith(100);
    });

    test('Should support call lifecycleUseCase at parent usecase and child usecase', (): void => {
      const onParentBind = jest.fn((entity: number): void => {
        void entity;
      });

      const onParentChange = jest.fn((newEntity: number, oldEntity: number): void => {
        void newEntity;
        void oldEntity;
      });

      const onParentUnbind = jest.fn((entity: number): void => {
        void entity;
      });

      const onChildBind = jest.fn((entity: number): void => {
        void entity;
      });

      const onChildChange = jest.fn((newEntity: number, oldEntity: number): void => {
        void newEntity;
        void oldEntity;
      });

      const onChildUnbind = jest.fn((entity: number): void => {
        void entity;
      });

      const parentUseCase = (): EntityReducers<number, Record<never, never>> => {
        const entityReducers = entityUseCase();

        lifecycleUseCase({
          onBind: onParentBind,
          onUnbind: onParentUnbind,
          onChange: onParentChange,
        });

        return {
          ...entityReducers,
        };
      };

      const childUseCase = (): EntityReducers<number, Record<never, never>> => {
        const parentReducers = parentUseCase();

        lifecycleUseCase({
          onBind: onChildBind,
          onUnbind: onChildUnbind,
          onChange: onChildChange,
        });

        return {
          ...parentReducers,
        };
      };

      const { result, unmount } = renderHook(
        (): CoreCollection<number, EntityReducers<number, Record<never, never>>> => {
          return useUseCase(5, childUseCase);
        },
      );

      const { current } = result;
      const [, { setEntity }] = current;

      expect(onParentBind).toHaveBeenCalledTimes(1);
      expect(onParentBind).toHaveBeenCalledWith(5);
      expect(onParentChange).toHaveBeenCalledTimes(0);

      expect(onChildBind).toHaveBeenCalledTimes(1);
      expect(onChildBind).toHaveBeenCalledWith(5);
      expect(onChildChange).toHaveBeenCalledTimes(0);

      act((): void => {
        setEntity(100);
      });

      expect(onParentBind).toHaveBeenCalledTimes(1);
      expect(onParentChange).toHaveBeenCalledTimes(1);
      expect(onParentChange).toHaveBeenCalledWith(100, 5);

      expect(onChildBind).toHaveBeenCalledTimes(1);
      expect(onChildChange).toHaveBeenCalledTimes(1);
      expect(onChildChange).toHaveBeenCalledWith(100, 5);

      expect(onParentUnbind).toHaveBeenCalledTimes(0);
      expect(onChildUnbind).toHaveBeenCalledTimes(0);

      unmount();

      expect(onParentUnbind).toHaveBeenCalledTimes(1);
      expect(onParentUnbind).toHaveBeenCalledWith(100);
      expect(onChildUnbind).toHaveBeenCalledTimes(1);
      expect(onChildUnbind).toHaveBeenCalledWith(100);
    });
  });

  describe('`useUseCase` should work the same as `useContextualCoreCollection`', (): void => {
    test('Provider should be returned in child component', (): void => {
      const onCore = jest.fn();

      const TestChild = (): React.ReactElement => {
        const core = useUseCase(fileUseCase);
        const { length } = core;
        const [file, , Provider] = core;

        useEffect((): void => {
          onCore(file, length, typeof Provider);
        });

        return <Fragment />;
      };

      const TestParent = (): React.ReactElement => {
        const [, , Provider] = useUseCase((): TestFile => {
          return { ...defaultFile, ext: EXT_1 };
        }, fileUseCase);

        return (
          <Provider>
            <TestChild />
          </Provider>
        );
      };

      render(<TestParent />);

      expect(onCore).toHaveBeenCalledWith({ ...defaultFile, ext: EXT_1 }, 3, 'function');
    });

    test('Provider should work in child component or popup component', (): void => {
      const onChange = jest.fn();
      const onRootFile = jest.fn();
      const onPopupFile = jest.fn();
      const buttonText = 'button';

      const Popup = (): React.ReactElement => {
        const [file, { setEntity }] = useUseCase(fileUseCase);

        const onClick = (): void => {
          setEntity({ ext: EXT_2 });
        };

        useEffect((): void => {
          onPopupFile(file);
        }, [file]);

        return <button onClick={onClick}>{buttonText}</button>;
      };

      const TestChild = (): React.ReactElement => {
        const [, , Provider] = useUseCase(fileUseCase);

        return createPortal(
          <Provider>
            <Popup />
          </Provider>,
          document.body,
        );
      };

      const TestParent = (): React.ReactElement => {
        const [file, , Provider] = useUseCase(
          (): TestFile => {
            return { ...defaultFile, ext: EXT_1 };
          },
          fileUseCase,
          { onChange },
        );

        useEffect((): void => {
          onRootFile(file);
        }, [file]);

        return (
          <Provider>
            <TestChild />
          </Provider>
        );
      };

      render(<TestParent />);

      expect(onRootFile).toHaveBeenCalledWith({ ...defaultFile, ext: EXT_1 });
      expect(onPopupFile).toHaveBeenCalledWith({ ...defaultFile, ext: EXT_1 });

      fireEvent.click(screen.getByText(buttonText));

      expect(onRootFile).toHaveBeenCalledWith({ ...defaultFile, ext: EXT_2 });
      expect(onPopupFile).toHaveBeenCalledWith({ ...defaultFile, ext: EXT_2 });
    });

    test('Should trigger Parent & Child to update', (): void => {
      const onParentUpdate = jest.fn();
      const onChildUpdate = jest.fn();
      const onPathChange = jest.fn();
      const onUndefinedEntity = jest.fn();

      const onSetPath = jest.fn((): string => {
        return PATH_1;
      });

      render(
        <div>
          <Parent onSetPath={onSetPath} onUpdate={onParentUpdate}>
            <Child onUpdate={onChildUpdate} onPathChange={onPathChange} onUndefinedEntity={onUndefinedEntity} />
          </Parent>
        </div>,
      );

      fireEvent.click(screen.getByText(PARENT_BUTTON_TEXT));
      expect(onSetPath).toHaveBeenCalledTimes(1);
      expect(onParentUpdate).toHaveBeenCalledTimes(1);
      expect(onChildUpdate).toHaveBeenCalledTimes(1);
      expect(onPathChange).toHaveBeenCalledWith(PATH_1);

      fireEvent.click(screen.getByText(CHILD_BUTTON_TEXT));
      expect(onSetPath).toHaveBeenCalledTimes(1);
      expect(onParentUpdate).toHaveBeenCalledTimes(2);
      expect(onChildUpdate).toHaveBeenCalledTimes(2);
      expect(onPathChange).toHaveBeenCalledWith(PATH_2);
      expect(onUndefinedEntity).toHaveBeenCalledTimes(0);
    });

    test('`usecase` should not be called at child component', (): void => {
      const mockUseCase = jest.fn(fileUseCase);

      const A = (): React.ReactElement => {
        useUseCase(mockUseCase);
        return <Fragment />;
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase(defaultFile, mockUseCase);

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);
      expect(mockUseCase).toHaveBeenCalledTimes(1);
    });

    test('reducer call should be cached if component is at rendering phase in child components', (): void => {
      const buttonText = 'button';

      const addReducer = jest.fn((entity: string, substring: string): string => {
        return entity + substring;
      });

      const stringUseCase = (): StringReducers => {
        const entityReducers = entityUseCase<string>();

        return {
          ...entityReducers,
          add: addReducer,
        };
      };

      const A = (): React.ReactElement => {
        const [, { add }] = useUseCase(stringUseCase);
        const update = useUpdate();

        const onClick = (): void => {
          update();
        };

        add('x');

        return <button onClick={onClick}>{buttonText}</button>;
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase('', stringUseCase);

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);

      expect(addReducer).toHaveBeenCalledTimes(1);
      expect(addReducer).toHaveBeenCalledWith('', 'x');
      expect(addReducer).toHaveReturnedWith('x');

      fireEvent.click(screen.getByText(buttonText));
      expect(addReducer).toHaveBeenCalledTimes(1);
    });

    test('reducer call should not be cached if component is not at rendering phase in child components', (): void => {
      const buttonText = 'button';

      const addReducer = jest.fn((entity: string, substring: string): string => {
        return entity + substring;
      });

      const stringUseCase = (): StringReducers => {
        const entityReducers = entityUseCase<string>();

        return {
          ...entityReducers,
          add: addReducer,
        };
      };

      const A = (): React.ReactElement => {
        const [, { add }] = useUseCase(stringUseCase);

        const onClick = (): void => {
          add('x');
        };

        useMount((): void => {
          add('x');
          add('x');
        });

        return <button onClick={onClick}>{buttonText}</button>;
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase('', stringUseCase);

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);

      expect(addReducer).toHaveBeenCalledTimes(2);
      expect(addReducer).toHaveBeenNthCalledWith(1, '', 'x');
      expect(addReducer).toHaveBeenNthCalledWith(2, '', 'x');

      fireEvent.click(screen.getByText(buttonText));
      expect(addReducer).toHaveBeenCalledTimes(3);
      expect(addReducer).toHaveBeenNthCalledWith(3, '', 'x');
    });

    test('reducer call should not be cached if entity or parameters have changed in child components', (): void => {
      let count = 0;
      let addedText = 'x';
      const setButtonText = 'button';
      const updateButtonText = 'update';

      const addReducer = jest.fn((entity: string, substring: string): string => {
        return entity + substring;
      });

      const stringUseCase = (): StringReducers => {
        const entityReducers = entityUseCase<string>();

        return {
          ...entityReducers,
          add: addReducer,
        };
      };

      const A = (): React.ReactElement => {
        const [, { add, setEntity }] = useUseCase(stringUseCase);
        const update = useUpdate();

        add(addedText);

        const onSet = (): void => {
          setEntity(`${count++}`);
        };

        const onUpdate = (): void => {
          update();
        };

        return (
          <div>
            <button onClick={onSet}>{setButtonText}</button>
            <button onClick={onUpdate}>{updateButtonText}</button>
          </div>
        );
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase('', stringUseCase);

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);

      expect(addReducer).toHaveBeenCalledTimes(1);
      expect(addReducer).toHaveBeenCalledWith('', 'x');

      fireEvent.click(screen.getByText(setButtonText));
      expect(addReducer).toHaveBeenCalledTimes(2);
      expect(addReducer).toHaveBeenCalledWith('0', 'x');
      expect(addReducer).toHaveReturnedWith('0x');

      addedText = 'y';
      fireEvent.click(screen.getByText(updateButtonText));
      expect(addReducer).toHaveBeenCalledTimes(3);
      expect(addReducer).toHaveBeenCalledWith('0', 'y');
      expect(addReducer).toHaveReturnedWith('0y');

      fireEvent.click(screen.getByText(updateButtonText));
      expect(addReducer).toHaveBeenCalledTimes(3);
    });

    test('`options.onChange` event should be triggered in orders', (): void => {
      let changeTimes = 0;

      const updateChangeTimes = (): number => {
        return ++changeTimes;
      };

      const onChangeA = jest.fn(updateChangeTimes);
      const onChangeB = jest.fn(updateChangeTimes);
      const onChangeC = jest.fn(updateChangeTimes);

      const buttonText = 'my button';

      const A = ({ children }: React.PropsWithChildren): React.ReactElement => {
        useUseCase(fileUseCase, { onChange: onChangeA });

        return <Fragment>{children}</Fragment>;
      };

      const B = (): React.ReactElement => {
        useUseCase(fileUseCase, { onChange: onChangeB });

        return <Fragment />;
      };

      const C = (): React.ReactElement => {
        const [, { setPath }, Provider] = useUseCase(defaultFile, fileUseCase, {
          onChange: onChangeC,
        });

        const onFirstClick = (): void => {
          setPath(PATH_1);
        };

        return (
          <Provider>
            <A>
              <B />
            </A>
            <button onClick={onFirstClick}>{buttonText}</button>
          </Provider>
        );
      };

      render(<C />);

      expect(changeTimes).toBe(0);
      fireEvent.click(screen.getByText(buttonText));
      expect(onChangeA).toHaveReturnedWith(2);
      expect(onChangeB).toHaveReturnedWith(3);
      expect(onChangeC).toHaveReturnedWith(1);
    });

    test('`options.onChange` should always trigger the latest one in child components', (): void => {
      const onFirstChange = jest.fn<(newEntity: TestFile, oldEntity: TestFile) => void>();
      const onSecondChange = jest.fn<(newEntity: TestFile, oldEntity: TestFile) => void>();

      let onChange = onFirstChange;
      const firstButtonText = 'first button';
      const secondButtonText = 'second button';

      const A = (): React.ReactElement => {
        const [, { setPath }] = useUseCase(fileUseCase, {
          onChange,
        });

        const onFirstClick = (): void => {
          setPath(PATH_1);

          onChange = onSecondChange;
        };

        const onSecondClick = (): void => {
          setPath('');
        };

        return (
          <Fragment>
            <button onClick={onFirstClick}>{firstButtonText}</button>
            <button onClick={onSecondClick}>{secondButtonText}</button>
          </Fragment>
        );
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase(defaultFile, fileUseCase);

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);

      expect(onFirstChange).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByText(firstButtonText));
      expect(onFirstChange).toHaveBeenCalledTimes(1);
      expect(onSecondChange).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByText(secondButtonText));
      expect(onFirstChange).toHaveBeenCalledTimes(1);
      expect(onSecondChange).toHaveBeenCalledTimes(1);

      expect(onSecondChange).toHaveBeenLastCalledWith(defaultFile, { ...defaultFile, ext: EXT_1, path: PATH_1 });
    });

    test('`options.watch` should be triggered at child components', (): void => {
      const onExtChange = jest.fn<(event: EntityWatchEvent<TestFile, string>) => void>();
      const firstButtonText = 'first button';

      const A = (): React.ReactElement => {
        const [, { setPath }] = useUseCase(fileUseCase, {
          watch: {
            ext: onExtChange,
          },
        });

        const onFirstClick = (): void => {
          setPath(PATH_1);
        };

        return <button onClick={onFirstClick}>{firstButtonText}</button>;
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase(defaultFile, fileUseCase, {});

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);

      expect(onExtChange).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByText(firstButtonText));
      expect(onExtChange).toHaveBeenCalledTimes(1);

      expect(onExtChange).toHaveBeenLastCalledWith({
        fieldPaths: ['ext'],
        newEntity: { ...defaultFile, ext: EXT_1, path: PATH_1 },
        oldEntity: defaultFile,
        newValue: EXT_1,
        oldValue: '',
      });
    });

    test('`options.watch` should be triggered in orders', (): void => {
      let changeTimes = 0;

      const updateChangeTimes = (e: EntityWatchEvent<TestFile, string>): number => {
        void e;
        return ++changeTimes;
      };

      const onChangeA = jest.fn(updateChangeTimes);
      const onChangeB = jest.fn(updateChangeTimes);
      const onChangeC = jest.fn(updateChangeTimes);

      const buttonText = 'my button';

      const A = ({ children }: React.PropsWithChildren): React.ReactElement => {
        useUseCase(fileUseCase, {
          watch: {
            ext: onChangeA,
          },
        });

        return <Fragment>{children}</Fragment>;
      };

      const B = (): React.ReactElement => {
        useUseCase(fileUseCase, {
          watch: {
            ext: onChangeB,
          },
        });

        return <Fragment />;
      };

      const C = (): React.ReactElement => {
        const [, { setPath }, Provider] = useUseCase(defaultFile, fileUseCase, {
          watch: {
            ext: onChangeC,
          },
        });

        const onFirstClick = (): void => {
          setPath(PATH_1);
        };

        return (
          <Provider>
            <A>
              <B />
            </A>
            <button onClick={onFirstClick}>{buttonText}</button>
          </Provider>
        );
      };

      render(<C />);

      expect(changeTimes).toBe(0);
      fireEvent.click(screen.getByText(buttonText));
      expect(onChangeA).toHaveReturnedWith(2);
      expect(onChangeB).toHaveReturnedWith(3);
      expect(onChangeC).toHaveReturnedWith(1);
    });

    test('`options.watch` should trigger the latest one in child components', (): void => {
      const onFirstExtChange = jest.fn<(event: EntityWatchEvent<TestFile, string>) => void>();
      const onSecondExtChange = jest.fn<(event: EntityWatchEvent<TestFile, string>) => void>();
      let onExtChange = onFirstExtChange;
      const firstButtonText = 'first button';
      const secondButtonText = 'second button';

      const A = (): React.ReactElement => {
        const [, { setPath }] = useUseCase(fileUseCase, {
          watch: {
            ext: onExtChange,
          },
        });

        const onFirstClick = (): void => {
          setPath(PATH_1);

          onExtChange = onSecondExtChange;
        };

        const onSecondClick = (): void => {
          setPath('');
        };

        return (
          <Fragment>
            <button onClick={onFirstClick}>{firstButtonText}</button>
            <button onClick={onSecondClick}>{secondButtonText}</button>
          </Fragment>
        );
      };

      const B = (): React.ReactElement => {
        const [, , Provider] = useUseCase(defaultFile, fileUseCase);

        return (
          <Provider>
            <A />
          </Provider>
        );
      };

      render(<B />);

      expect(onFirstExtChange).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByText(firstButtonText));
      expect(onFirstExtChange).toHaveBeenCalledTimes(1);
      expect(onSecondExtChange).toHaveBeenCalledTimes(0);

      fireEvent.click(screen.getByText(secondButtonText));
      expect(onFirstExtChange).toHaveBeenCalledTimes(1);
      expect(onSecondExtChange).toHaveBeenCalledTimes(1);

      expect(onSecondExtChange).toHaveBeenLastCalledWith({
        fieldPaths: ['ext'],
        newEntity: defaultFile,
        oldEntity: { ...defaultFile, ext: EXT_1, path: PATH_1 },
        newValue: '',
        oldValue: EXT_1,
      });
    });
  });

  describe('`useUseCase` should work the same as `useReducers`', (): void => {
    test('`entity` should equal `defaultFile`', (): void => {
      const { result } = renderHook((): MathReducers => {
        return useUseCase(mathUseCase);
      });

      const { current: reducers } = result;

      expect(Array.isArray(reducers)).toBe(false);
    });

    test('returned reducer should work', (): void => {
      const { result } = renderHook((): MathReducers => {
        return useUseCase(mathUseCase);
      });

      const { current: reducers } = result;
      const { add } = reducers;

      expect(add(1, 2)).toBe(3);
    });

    test('`usecase` should be called only once if deps has not provided', (): void => {
      const mockUseCase = jest.fn(mathUseCase);

      const { rerender } = renderHook((): MathReducers => {
        return useUseCase(mockUseCase);
      });

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      rerender();
      expect(mockUseCase).toHaveBeenCalledTimes(1);
    });

    test('`usecase` should be called only once if deps has not changed', (): void => {
      const mockUseCase = jest.fn(mathUseCase);

      const { rerender } = renderHook((): MathReducers => {
        return useUseCase(mockUseCase, {}, [1, 'x']);
      });

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      rerender();
      expect(mockUseCase).toHaveBeenCalledTimes(1);
    });

    test('`usecase` should be called if deps has changed', (): void => {
      let i = 0;
      const mockUseCase = jest.fn(mathUseCase);

      const { rerender } = renderHook((): MathReducers => {
        return useUseCase(mockUseCase, {}, [i++, 'x']);
      });

      expect(mockUseCase).toHaveBeenCalledTimes(1);

      rerender();
      expect(mockUseCase).toHaveBeenCalledTimes(2);
    });

    test('reducer call should not be cached if component is at rendering phase', (): void => {
      const buttonText = 'button';

      const CacheTestComponent = (): React.ReactElement => {
        const { subtraction } = useUseCase(mathUseCase);
        const update = useUpdate();

        const onClick = (): void => {
          update();
        };

        subtraction(5, 3);

        return <button onClick={onClick}>{buttonText}</button>;
      };

      render(<CacheTestComponent />);

      expect(subtractionReducer).toHaveBeenCalledTimes(1);
      expect(subtractionReducer).toHaveBeenCalledWith(5, 3);
      expect(subtractionReducer).toHaveReturnedWith(2);

      fireEvent.click(screen.getByText(buttonText));
      expect(subtractionReducer).toHaveBeenCalledTimes(2);

      fireEvent.click(screen.getByText(buttonText));
      expect(subtractionReducer).toHaveBeenCalledTimes(3);
    });

    test('reducer call should not be cached if component is not at rendering phase', (): void => {
      const buttonText = 'button';

      const CacheTestComponent = (): React.ReactElement => {
        const { subtraction } = useUseCase(mathUseCase);

        const onClick = (): void => {
          subtraction(5, 3);
        };

        useMount((): void => {
          subtraction(5, 3);
          subtraction(5, 3);
        });

        return <button onClick={onClick}>{buttonText}</button>;
      };

      render(<CacheTestComponent />);

      expect(subtractionReducer).toHaveBeenCalledTimes(2);
      expect(subtractionReducer).toHaveBeenNthCalledWith(1, 5, 3);
      expect(subtractionReducer).toHaveNthReturnedWith(1, 2);
      expect(subtractionReducer).toHaveBeenNthCalledWith(2, 5, 3);
      expect(subtractionReducer).toHaveNthReturnedWith(2, 2);

      fireEvent.click(screen.getByText(buttonText));
      expect(subtractionReducer).toHaveBeenCalledTimes(3);
      expect(subtractionReducer).toHaveBeenNthCalledWith(3, 5, 3);
      expect(subtractionReducer).toHaveNthReturnedWith(3, 2);
    });

    test('reducer call should not be cached if parameters have changed', (): void => {
      let count = 0;
      const buttonText = 'button';

      const StringUseCaseTestComponent = (): React.ReactElement => {
        const { subtraction } = useUseCase(mathUseCase);
        const update = useUpdate();

        subtraction(5, count++);

        const onUpdate = (): void => {
          update();
        };

        return (
          <div>
            <button onClick={onUpdate}>{buttonText}</button>
          </div>
        );
      };

      render(<StringUseCaseTestComponent />);

      expect(subtractionReducer).toHaveBeenCalledTimes(1);
      expect(subtractionReducer).toHaveBeenCalledWith(5, 0);

      fireEvent.click(screen.getByText(buttonText));
      expect(subtractionReducer).toHaveBeenCalledTimes(2);
      expect(subtractionReducer).toHaveBeenCalledWith(5, 1);
      expect(subtractionReducer).toHaveReturnedWith(4);
    });

    test('`options.extraValue` should be added after call `add` method', (): void => {
      const { result } = renderHook((): MathReducers => {
        return useUseCase(mathUseCase, { extraValue: 5 });
      });

      const { current: reducers } = result;
      const { add } = reducers;

      expect(add(1, 2)).toBe(8);
    });

    test('when `options` has changed, it should not trigger update', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): Dispatch<number> => {
        const [extraValue, setExtraValue] = useState(0);
        const reducers = useUseCase(mathUseCase, { extraValue });

        useUpdateEffect((): void => {
          onUpdate();
        }, [reducers]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [reducers]);

        return setExtraValue;
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current(3);
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);
    });

    test('when `deps` change, it should update reducers', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): Dispatch<number> => {
        const [extraValue, setExtraValue] = useState(0);
        const reducers = useUseCase(mathUseCase, { extraValue }, [extraValue]);

        useUpdateEffect((): void => {
          onUpdate();
        }, [reducers]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [reducers]);

        return setExtraValue;
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current(3);
      });

      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(onDeepUpdate).toHaveBeenCalledTimes(1);
    });

    test('empty `deps` should not update reducers', (): void => {
      const onUpdate = jest.fn();
      const onDeepUpdate = jest.fn();

      const { result } = renderHook((): Dispatch<number> => {
        const [extraValue, setExtraValue] = useState(0);
        const reducers = useUseCase(mathUseCase, { extraValue }, []);

        useUpdateEffect((): void => {
          onUpdate();
        }, [reducers]);

        useDeepCompareUpdate((): void => {
          onDeepUpdate();
        }, [reducers]);

        return setExtraValue;
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);

      act((): void => {
        result.current(3);
      });

      expect(onUpdate).toHaveBeenCalledTimes(0);
      expect(onDeepUpdate).toHaveBeenCalledTimes(0);
    });

    test('should not trigger update', (): void => {
      const onUpdate = jest.fn();

      render(<MathParent onUpdate={onUpdate} />);
      fireEvent.click(screen.getByText(PARENT_BUTTON_TEXT));
      expect(onUpdate).toHaveBeenCalledTimes(0);
    });
  });
});
