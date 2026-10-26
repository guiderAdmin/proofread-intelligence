---
name: antihelucination
version: 1.0.0
description: Prevents hallucinations in AI responses by validating factual claims against source material and cross-checking with external knowledge bases
---

This skill implements comprehensive anti-hallucination validation for AI responses. It:

1. **Source Verification**: Cross-checks all factual claims against original documents, code, and context
2. **Knowledge Base Validation**: Verifies information against reliable external sources
3. **Temporal Consistency**: Ensures dates, versions, and timestamps are consistent
4. **Context Boundary Checking**: Prevents AI from going beyond established scope or assumptions
5. **Citation Requirement**: Forces proper citation of sources for all claims

The skill can be applied to:
- Document analysis and summarization
- Code review and documentation
- Research and fact-checking
- User query responses

Usage: Use when generating content that requires factual accuracy, especially for documentation, reports, or knowledge-based responses.

### Integration Points

The skill can be integrated with:
- Content generation workflows
- Documentation systems
- Code review processes
- Research assistants

### Validation Rules

- **Mandatory Citations**: All factual claims must include source references
- **Cross-Reference**: Key facts are verified against multiple sources when possible
- **Confidence Scoring**: Claims are scored for reliability (high/medium/low confidence)
- **Uncertainty Handling**: Ambiguous information is clearly marked as uncertain

### Common Hallucination Patterns Detected

1. Fabricated statistics or data points
2. Incorrect attribution of quotes or citations
3. Outdated information presented as current
4. Incorrect assumption about system capabilities
5. Factual errors in domain-specific terminology

### Configuration

The skill maintains a validation cache to avoid repeated checks and can be configured with:
- Citation format preferences
- Trusted source domains
- Allowed uncertainty thresholds
- Auto-correction suggestions for common errors

### Performance Considerations

- Real-time validation for fast feedback loops
- Caching of verified facts for repeated queries
- Progressive validation (light → deep) based on user needs
- Fallback mechanisms when validation sources are unavailable