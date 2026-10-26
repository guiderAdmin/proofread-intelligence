---
name: agent-orchestration
version: 1.1.0
description: Manages subagent execution, task delegation, and cross-agent communication within the Claude agentic loop.
---

This skill defines the strategy for orchestrating subagents effectively, ensuring complex tasks are broken down and executed efficiently within the agent ecosystem.

### Task Delegation Strategy

When facing a large, multi-step task, apply the following workflow:

1.  **Decomposition**: Break the primary user goal into discrete, manageable sub-tasks.
2.  **Assignment**: Assign each sub-task to the most appropriate agent type (e.g., researcher, coder, tester, architect).
3.  **Coordination**: Define clear inputs and expected outputs for each agent.
4.  **Feedback Loop**: Monitor subagent outputs and re-delegate or adjust instructions as needed.
5.  **Synthesis**: Aggregate sub-task outputs into the final response for the user.

### Best Practices

*   **Granular Tasks**: Keep sub-tasks focused. A subagent should ideally have one primary objective.
*   **Context Isolation**: Pass only necessary context to subagents to reduce token usage and avoid potential drift.
*   **Clear Instructions**: Be specific about desired format, constraints, and success criteria for each subagent.
*   **Error Handling**: Anticipate failure modes in subtasks and include instructions for retries or graceful degradation.
*   **Validation**: Verify outputs from subagents before incorporating them into the final response, especially for critical data.

### Orchestration Patterns

*   **Sequential Pipeline**: Subagent A performs work, output is passed as input to Subagent B, and so on.
*   **Parallel Execution**: Multiple subagents are dispatched simultaneously to perform independent research or coding tasks, with results merged afterwards.
*   **Manager/Worker**: A master agent coordinates the work of specialized worker agents, managing state and re-assignment.
*   **Dynamic Loop**: A subagent iteratively refines its work until a predefined condition (e.g., test pass, performance threshold) is met.

### Implementation Guidelines

*   **Agent Initialization**: Use `agent()` or `Workflow` for spawning subagents.
*   **Result Handling**: Store results and track subagent completion. Use task notifications to detect when background workflows finish.
*   **State Management**: Maintain a shared state object for complex tasks to keep track of progress and findings.
*   **Cost Efficiency**: Balance parallelism with token consumption. Do not spawn unnecessary subagents for trivial tasks.

### When to use orchestration
- When the task exceeds the capabilities of a single agent pass.
- When independent research, coding, or testing tasks can be run concurrently.
- When building a complex, modular AI application.

### Quality Assurance

*   Ensure subagent output adheres to the expected schema.
*   Use `ReportFindings` to formalize results from subagents for review.
*   Monitor token usage for long-running orchestration tasks.
*   Verify that context is correctly propagated between agents in a pipeline.

This skill is essential for building scalable, robust agent-based systems that handle complex, multifaceted objectives.