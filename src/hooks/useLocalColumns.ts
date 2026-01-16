import { useEffect, useMemo, useState } from 'react'
import { type ColumnsStateType, type ResizableColumnType } from '../type'
import { isString } from '../utils'
import { useGetDataIndexColumns } from './useGetDataIndexColumns'
import { useMemoizedFn } from './useMemoizedFn'

interface LocalColumnsProp<T> {
  columnsState?: ColumnsStateType
  resizableColumns?: T[]
  columns?: T[]
}

function mergeColumns<T extends ResizableColumnType[]>(src: T, target: T, mergeKey: string): T {
  const res = src

  if (Array.isArray(res) && Array.isArray(target)) {
    res.forEach((t, i) => {
      if (t?.children) {
        mergeColumns(t.children, target[i]?.children, mergeKey)
      } else {
        res[i][mergeKey] =
          target.find((x) => {
            const targetDataIndex = Array.isArray(x.dataIndex) ? x.dataIndex.join('-') : x.dataIndex
            const resDataIndex = Array.isArray(res[i].dataIndex) ? res[i].dataIndex.join('-') : res[i].dataIndex
            return targetDataIndex === resDataIndex
          })?.[mergeKey] || res[i][mergeKey]
        // {} 有可能修改成 { [mergeKey]: undefined }，影响 Table.SELECTION_COLUMN 和 Table.EXPANDABLE_COLUMN 的判断
        if (res[i][mergeKey] === undefined) {
          delete res[i][mergeKey]
        }
      }
    })
  }

  return res
}

function useLocalColumns<T extends ResizableColumnType>({
  columnsState,
  resizableColumns,
  columns,
}: LocalColumnsProp<T>) {
  // 列设置需要每一个column都有dataIndex或key
  const columnsProp = useGetDataIndexColumns(columns)

  // 初始化本地columns
  const initLocalColumns = useMemoizedFn(() => {
    const { persistenceType, persistenceKey } = columnsState || {}

    if (!persistenceKey || !persistenceType) {
      return columnsProp
    }
    if (typeof window === 'undefined') return columnsProp

    // 从持久化中读取数据
    const storage = window[persistenceType]

    try {
      const localResizableColumns = JSON.parse(storage?.getItem(persistenceKey) || '{}')?.resizableColumns
      return mergeColumns<T[]>(columnsProp || [], localResizableColumns, 'width')
    } catch (error) {
      console.error(error)
    }
  })

  const [localColumns, setLocalColumns] = useState<T[] | undefined>(initLocalColumns)

  useEffect(() => {
    setLocalColumns(initLocalColumns())
  }, [columnsProp])

  // 把resizableColumns存储在本地
  useEffect(() => {
    const { persistenceType, persistenceKey } = columnsState || {}

    if (!persistenceKey || !persistenceType || !resizableColumns?.length) {
      return
    }
    if (typeof window === 'undefined') return
    // 给持久化中设置数据
    const storage = window[persistenceType]

    try {
      const processColumn = (column: T): ResizableColumnType => {
        const localCol: ResizableColumnType = {
          dataIndex: column.dataIndex,
          key: column.key,
          width: column.width,
        }

        if (isString(column.title)) {
          localCol.title = column.title
        }

        if (column.children) {
          localCol.children = column.children.map(processColumn)
        }

        return localCol
      }

      storage.setItem(
        persistenceKey,
        JSON.stringify({
          ...JSON.parse(storage?.getItem(persistenceKey) || '{}'),
          resizableColumns: resizableColumns.map(processColumn),
        }),
      )
    } catch (error) {
      console.error(error)
    }
  }, [resizableColumns])

  // reset
  const resetLocalColumns = useMemoizedFn((resetStorage: boolean = true) => {
    setLocalColumns([...((resetStorage ? columns : columnsProp) || [])])
  })

  return {
    localColumns: useMemo(() => localColumns, [localColumns]),
    resetLocalColumns,
  }
}

export { useLocalColumns }
