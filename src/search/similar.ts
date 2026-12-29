import type { Company } from '../data/types'
import type { SearchIndex } from './buildIndex'

export interface SimilarCompany {
  company: Company
  relation: string
}

/** Companies someone could mistake for this one, closest first. */
export function findSimilar(index: SearchIndex, target: Company): SimilarCompany[] {
  const self = index.entries.find((entry) => entry.company.cin === target.cin)
  if (!self) return []

  const ranked = index.entries.flatMap((entry) => {
    if (entry === self) return []
    const { company, name, oldName } = entry
    const found = (rank: number, relation: string) => [{ rank, company, relation }]
    if (name.fullKey === self.name.fullKey) return found(0, 'Same name')
    if (name.stemKey === self.name.stemKey) return found(1, 'Nearly the same name')
    if (self.oldName && name.stemKey === self.oldName.stemKey) {
      return found(2, 'Uses this company’s old name today')
    }
    if (oldName && oldName.stemKey === self.name.stemKey) return found(3, 'Used this name in the past')
    return []
  })
  return ranked
    .sort((a, b) => a.rank - b.rank || b.company.incorporated.localeCompare(a.company.incorporated))
    .map(({ company, relation }) => ({ company, relation }))
}
