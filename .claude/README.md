# Proofreader Agent - Claude Configuration

This directory contains the production-grade instructions and skills for the Claude Agent. These are used to ensure consistency, safety, and architectural integrity across the project.

## Available Skills (`.claude/skills/`)

- **[[isolation-work-skill]]**: Safety protocols to prevent feature cross-contamination.
- **[[antihelucination-skill]]**: Factual verification and accuracy enforcement.
- **[[design-system-skill]]**: UI/UX standards, tokens, and component guidelines.
- **[[design-system-architecture-skill]]**: System architecture and data flow patterns.
- **[[agent-orchestration-skill]]**: Guidelines for task delegation and multi-agent coordination.

## Usage
Claude automatically reads this directory to understand project constraints. When working on features:
1. Always prioritize **Isolation Work** to avoid breaking existing code.
2. Follow the **Design System Architecture** when adding new modules.
3. Adhere to the **Design System** for all UI/UX implementations.
