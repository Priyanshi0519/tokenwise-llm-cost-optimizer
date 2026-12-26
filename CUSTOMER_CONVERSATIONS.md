# Customer Conversations and User Research

## Research Objective

The objective of this research was to understand how software engineers use AI tools in their daily workflows, how they select models, and whether their usage patterns reveal opportunities for reducing AI expenditure without compromising productivity.

The findings draw on professional interactions and observations during my Microsoft internship. Expenditure figures are approximate, and the summaries reflect recollections rather than recorded interview transcripts.

## 1. Prachi Doshi

**Role:** Software Development Engineer  
**Organisation:** Microsoft  
**Company stage:** Established enterprise  
**Primary AI tools:** GitHub Copilot, Claude Opus and other available models  
**Estimated monthly AI expenditure:** $200–$300 (unverified)

### Usage and Key Findings

Prachi followed a selective approach to using AI in software development. While working with Kusto Query Language (KQL), she generally preferred writing straightforward queries herself rather than relying on an AI assistant for every task. For more complex queries and technical problems, she used AI when it could meaningfully reduce development effort.

Another interesting observation was her approach to model selection. Instead of consistently using the most capable model available through Copilot, she selected models according to the complexity of the task. Simpler requirements could be handled using smaller models, while more demanding problems justified using Claude Opus or another highly capable model.

### What Surprised Me

Effective AI usage does not necessarily mean using AI more frequently. Knowing when to use AI and which model to select can be equally important.

Her approach demonstrated that cost optimisation can happen naturally when developers understand the relationship between task complexity and model capability.

### Implications for TokenWise

This observation reinforced the importance of task-specific quality tiers and model routing. TokenWise should distinguish between workloads that genuinely require frontier-level capabilities and those that can be handled by less expensive models.

It also supports providing multiple recommendations with explicit quality trade-offs rather than suggesting a single model solely on the basis of price.

---

## 2. Durgesh Pachghare

**Role:** Software Development Engineer II  
**Organisation:** Microsoft  
**Company stage:** Established enterprise  
**Primary AI tools:** Claude Opus and agentic development tools  
**Estimated monthly AI expenditure:** Approximately $800 (unverified)

### Usage and Key Findings

Durgesh used AI extensively for engineering tasks, particularly through agentic workflows. His approach involved assigning well-defined tasks to multiple agents and independently reviewing their outputs before incorporating the results into the codebase.

A distinguishing aspect of his workflow was the quality of his prompts. Rather than starting with vague requirements and repeatedly correcting the generated output, he provided relevant context, technical constraints and clear expectations upfront.

He generally preferred highly capable models such as Claude Opus because the tasks he handled often involved complex engineering decisions, implementation details and substantial code changes.

Although his estimated AI expenditure was considerably higher than that of a selective user, the complexity of his work provided a reasonable justification for using premium models.

### What Surprised Me

Higher AI expenditure does not automatically indicate inefficient usage. An expensive model can deliver better overall value when it reduces engineering effort, unnecessary iterations and implementation errors.

The effectiveness of an AI workflow depends on both model capability and how clearly the developer communicates the task.

### Implications for TokenWise

This observation reinforced the need for a frontier-quality constraint that prevents inappropriate model downgrades.

For quality-sensitive workloads, TokenWise should explore alternatives such as prompt caching, batching where latency permits, and commitment-based discounts before recommending a less capable model.

It also highlighted an opportunity for future support for agentic workloads involving multiple model calls, repeated context and varying task complexity.

---

## 3. Kabir Bajaj

**Role:** Software Engineering Intern  
**Organisation:** Microsoft during the internship; subsequently Sarvam AI  
**Company stage:** Established enterprise / AI startup  
**Primary AI tool:** OpenAI Codex  
**Estimated monthly AI expenditure:** Approximately $1,500 (unverified)

### Usage and Key Findings

Kabir represented a more extensive AI-assisted development workflow. He relied heavily on AI across different stages of software development, including implementation and resolving technical problems.

Unlike the selective model usage observed in other workflows, his approach involved using highly capable models for a broad range of tasks, regardless of whether every individual task required frontier-level reasoning.

This approach offered convenience and reduced the effort involved in repeatedly deciding which model to use. However, it also suggested a potential opportunity for cost optimisation, particularly when simpler tasks were being processed using expensive models.

His estimated AI expenditure was the highest among the three usage patterns considered in this research.

### What Surprised Me

Developers may prioritise convenience and development speed over the financial implications of individual AI requests, particularly when AI tooling is readily available.

Manually selecting the most cost-effective model for every task introduces additional effort, which may discourage developers from optimising their usage.

### Implications for TokenWise

This observation reinforced the value of request routing as an optimisation strategy.

TokenWise should help users estimate the financial impact of redirecting simpler requests to lower-cost models while retaining premium models for complex workloads.

The recommendation interface should clearly communicate assumptions, estimated savings and quality trade-offs so that users can make informed decisions without manually comparing every available model.

---

## Comparative Findings

| User | Usage pattern | Estimated monthly expenditure | Potential optimisation opportunity |
|---|---|---:|---|
| Prachi Doshi | Selective, complexity-based model selection | $200–$300 | Further pricing comparison and caching |
| Durgesh Pachghare | Quality-first agentic development | ~$800 | Context caching and commitment discounts |
| Kabir Bajaj | Extensive AI-assisted development | ~$1,500 | Model routing and selective downgrading |

## Product Decisions Informed by Research

These observations reinforced five important product decisions:

1. **Task-specific quality tiers:** Model suitability should depend on the workload rather than a universal model ranking.
2. **Quality preservation:** Cost reduction should not require sacrificing capabilities that are essential to the user's work.
3. **Request routing:** Simpler requests may be redirected to less expensive models when the workload supports such a distinction.
4. **Multiple optimisation strategies:** Model downgrading alone is insufficient for users who genuinely require frontier-level performance.
5. **Transparent recommendations:** Savings estimates should explain their assumptions, limitations and potential quality trade-offs.

## Research Limitations

These findings represent a small qualitative sample of engineering workflows. The expenditure estimates were not independently verified against billing records, and expenditure on coding assistants is not necessarily equivalent to direct API expenditure.

Further structured interviews with engineering managers, startup founders and teams responsible for production LLM API budgets would help validate purchasing behaviour, willingness to pay and the practical adoption of TokenWise recommendations.

## Conclusion

The most important takeaway is that AI cost optimisation should focus on obtaining the required outcome at an appropriate cost rather than simply minimising expenditure.

Different engineering workflows have different quality requirements, usage patterns and opportunities for savings. TokenWise addresses this distinction by combining deterministic cost calculations, task-specific model suitability, configurable optimisation strategies and transparent recommendations.