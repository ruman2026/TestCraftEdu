/** Pickers for ADM-11 and its OV-28 wizard (P2-S9a). Names only, no question content. */
export interface SourceOptionsDTO {
  bodies: Array<{ id: string; code: string; nameBn: string; isBoard: boolean }>;
  papers: Array<{ id: string; subjectId: string; subjectNameBn: string; nameBn: string }>;
  subjects: Array<{ id: string; nameBn: string }>;
}
