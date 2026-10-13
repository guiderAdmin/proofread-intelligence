export function buildLocalSkillMemory(chapter, pages) {
  const firstPageText = (pages[0]?.textExtract || "").trim();
  const overview = firstPageText 
    ? `Chapter begins with: "${firstPageText.slice(0, 300).replace(/\s+/g, ' ')}..."`
    : `This is Chapter ${chapter.number} (${chapter.title || 'Untitled'}), consisting of pages ${chapter.startPage} to ${chapter.endPage}.`;

  const topics = new Set();
  for (const page of pages) {
    const lines = (page.textExtract || "").split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.length > 3 && trimmed.length < 60 && !/^[a-z]/.test(trimmed) && !/[.!?]$/.test(trimmed)) {
        topics.add(trimmed.replace(/\s+/g, ' '));
      }
      if (topics.size >= 8) break;
    }
    if (topics.size >= 8) break;
  }

  return {
    chapterKind: "general",
    centralTopic: chapter.title || `Chapter ${chapter.number}`,
    overview: overview,
    inScopeTopics: Array.from(topics),
    outOfScopeRules: [],
    characters: [],
    storyContinuity: [],
    conceptsAndRules: ["Context established visually."],
    learningObjectives: [],
    activities: []
  };
}
