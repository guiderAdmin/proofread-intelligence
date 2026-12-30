export function serializeSession(doc, includeContent = false) {
  const d = doc?.toObject ? doc.toObject() : doc;
  const activities = Array.isArray(d?.activities) ? d.activities : [];
  const chatHistory = Array.isArray(d?.chatHistory) ? d.chatHistory : [];
  return {
    id: String(d._id),
    title: d.title,
    filename: d.filename,
    proofreaderBookId: d.proofreaderBookId ? String(d.proofreaderBookId) : null,
    stage: d.stage,
    subject: d.subject,
    language: d.language,
    taggingGranularity: d.taggingGranularity === "whole_page" ? "whole_page" : "block",
    targetSdgs: d.targetSdgs || [],
    pageCount: d.pageCount || 1,
    activityCount: activities.length,
    messageCount: chatHistory.length,
    omittedCount: d.omittedCount || 0,
    lastActivePage: d.lastActivePage || 1,
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : new Date().toISOString(),
    ...(includeContent
      ? {
          structuredMarkdown: d.structuredMarkdown || "",
          mappedBlocks: Array.isArray(d.mappedBlocks) ? d.mappedBlocks : [],
          activities,
          chatHistory,
        }
      : {}),
  };
}
