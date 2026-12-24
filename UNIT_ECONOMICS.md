# Unit Economics

## Business Model and Customer Value

TokenWise is designed as a free lead-generation tool for Meterline rather than a standalone paid calculator. Its purpose is to identify companies with meaningful LLM expenditure and demonstrate potential savings before introducing a commercial conversation.

For this analysis, I assume that Meterline earns a recurring service fee by helping customers procure and manage LLM capacity. Since Meterline is fictional, the following numbers are proposed assumptions rather than actual commercial data.

Consider a customer spending $10,000 per month on LLM APIs. If Meterline manages $5,000 of that expenditure and earns a 10% service fee, its economics would be:

| Metric | Value |
|---|---:|
| Monthly managed expenditure | $5,000 |
| Annual managed contract volume | $60,000 |
| Monthly Meterline revenue | $500 |
| Annual recurring revenue | $6,000 |
| Assumed gross margin | 70% |
| Annual gross profit | $4,200 |

The managed expenditure is not counted as Meterline's revenue. Only the recurring service fee contributes to ARR.

## Customer Acquisition Cost

Although my initial distribution strategy does not require paid advertising, acquisition is not completely free. Research, outreach, content creation and customer conversations require time.

I assign an illustrative internal labour cost of $20 per hour.

| Channel | Hours | Acquisition cost | Completed calculations | Cost per acquired user |
|---|---:|---:|---:|---:|
| Direct outreach | 15 | $300 | 30 | $10 |
| Developer communities | 10 | $200 | 30 | $6.67 |
| Educational content | 15 | $300 | 25 | $12 |
| Organic report sharing | 5 | $100 | 15 | $6.67 |
| Total | 45 | $900 | 100 | $9 |

These figures follow the first-100-user acquisition plan in GTM.md.

## Conversion Funnel

My initial target funnel for every 100 completed calculations is:

- 40 users save a report: 40% conversion.
- 8 report owners book a consultation: 20% conversion.
- 2 consultations convert into paying customers: 25% conversion.

This produces an overall user-to-customer conversion rate of 2%.

Assuming eight consultations require one hour each, including preparation and follow-up, the additional sales labour cost is $160.

Total acquisition cost = $900 + $160 = $1,060.

Blended customer acquisition cost = $1,060 / 2 = $530.

Monthly gross profit per customer = $500 × 70% = $350.

Estimated CAC payback period = $530 / $350 = 1.51 months.

The first-year gross profit from two customers would be $8,400, compared with $1,060 in acquisition and consultation costs.

At the assumed 40% report-save rate and 20% report-to-call conversion, the call-to-customer conversion rate must exceed approximately 3.2% to recover these acquisition costs from first-year gross profit. This excludes fixed operating expenses.

## Path to $1 Million ARR in 18 Months

At $6,000 ARR per customer:

Required active customers = $1,000,000 / $6,000 = approximately 167.

At a 2% user-to-customer conversion rate, acquiring 167 customers would require approximately 8,350 completed calculations, assuming no churn.

A possible growth scenario is:

| Period | Monthly completed calculations | Total calculations |
|---|---:|---:|
| Months 1–3 | 100 | 300 |
| Months 4–6 | 250 | 750 |
| Months 7–12 | 500 | 3,000 |
| Months 13–18 | 1,000 | 6,000 |
| Total | | 10,050 |

At 2% conversion, this produces approximately 201 acquired customers.

Assuming 85% remain active at month 18, approximately 171 customers would remain, representing $1,026,000 ARR.

## Risks and Validation

The most uncertain assumptions are willingness to sign a procurement contract, conversion rates, managed expenditure and customer retention.

The application currently uses free-tier infrastructure for development and demonstration. At production scale, hosting, database, LLM inference, email delivery, support and security would introduce additional costs.

TokenWise's $5 daily LLM budget cap protects against uncontrolled inference expenditure, but it is not a complete operating-cost estimate.

I would validate these assumptions through customer conversations and early funnel data before investing heavily in distribution. The objective is profitable customer acquisition, not simply increasing calculator usage.