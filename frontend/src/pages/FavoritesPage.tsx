import { DocumentsExplorer } from '../components/documents/DocumentsExplorer'

export function FavoritesPage() {
  return (
    <DocumentsExplorer
      title="Favorites"
      description="Documents you've starred for quick access."
      lockFavorites
    />
  )
}
