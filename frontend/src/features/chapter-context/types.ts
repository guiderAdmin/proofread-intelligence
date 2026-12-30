export interface ChapterMemory {
  chapterKey: string;
  title: string;
  startPage: number;
  endPage: number;
  compactContext?: string;
  customContextOverride?: string;
}

