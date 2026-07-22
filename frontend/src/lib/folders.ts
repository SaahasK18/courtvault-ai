import type { FolderTreeNode } from '../api/types'

export interface FlatFolder {
  id: string
  name: string
  depth: number
  document_count: number
}

/** Depth-first flatten of the folder tree, preserving order, for menus. */
export function flattenFolders(nodes: FolderTreeNode[], depth = 0): FlatFolder[] {
  const result: FlatFolder[] = []
  for (const node of nodes) {
    result.push({
      id: node.id,
      name: node.name,
      depth,
      document_count: node.document_count,
    })
    if (node.children.length > 0) {
      result.push(...flattenFolders(node.children, depth + 1))
    }
  }
  return result
}

/** Find a node anywhere in the tree by id. */
export function findFolder(
  nodes: FolderTreeNode[],
  id: string,
): FolderTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findFolder(node.children, id)
    if (found) return found
  }
  return null
}

/**
 * Return the ancestry path (root → target) for a folder id, or an empty array
 * if not found. Used for breadcrumbs.
 */
export function folderPath(nodes: FolderTreeNode[], id: string): FolderTreeNode[] {
  for (const node of nodes) {
    if (node.id === id) return [node]
    const childPath = folderPath(node.children, id)
    if (childPath.length > 0) return [node, ...childPath]
  }
  return []
}
