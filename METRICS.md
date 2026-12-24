# Product Metrics

## North Star Metric

My North Star metric is the number of unique qualified consultation requests generated per month.

I would define a qualified consultation request as one where:

- The user has completed a valid workload calculation.
- The estimated actionable monthly savings exceed $1,000.
- The user has voluntarily provided their contact information and expressed interest in a Meterline consultation.

Repeated submissions from the same prospective customer should not be counted as separate qualified leads.

I chose this metric because TokenWise is primarily a lead-generation tool. A large number of calculator visits does not necessarily translate into business value. Qualified consultation requests indicate that users have discovered a meaningful savings opportunity and are interested in acting on it.

A consultation request is not equivalent to a booked meeting or a paying customer, so these later stages should be tracked separately.

## Three Input Metrics

| Metric | Definition | Initial target |
|---|---|---:|
| Calculator completion rate | Successful calculations divided by calculator starts | 60% |
| Report-save conversion rate | Unique users saving reports divided by users completing calculations | 40% |
| Qualified report-to-consultation conversion | Qualified consultation requests divided by saved reports with actionable monthly savings above $1,000 | 30% |

The proportion of reports exceeding $1,000 in monthly savings should also be monitored to evaluate whether distribution channels are reaching the intended audience.

## Instrumentation

I would first instrument the complete user journey through structured analytics events:

- `calculator_started`
- `ai_intake_completed`
- `ai_intake_failed`
- `calculation_completed`
- `report_saved`
- `consultation_requested`
- `consultation_booked`
- `customer_converted`

Useful event properties would include acquisition channel, manual or AI-assisted input, workload count, savings band, calculation status and processing latency.

I would avoid collecting raw workload descriptions, email addresses, company names or detailed token usage in analytics events. Contact information should remain within the restricted lead-management system.

Report-save and consultation-request events should be recorded after successful server-side persistence rather than relying only on button clicks.

These events represent a proposed analytics implementation. The current MVP already persists reports and consultation interest, but a complete analytics pipeline and CRM integration remain future work.

## When I Would Change Direction

My initial week-one target is 150 relevant visitors, 25 completed calculations, 10 saved reports and three qualified consultation requests.

After collecting a meaningful initial sample, I would investigate the following:

- Calculator completion below 40% across 100 starts: simplify onboarding and workload inputs.
- Report-save conversion below 20% across 100 completed calculations: improve recommendation clarity and credibility.
- Qualified consultation conversion below 10% across 30 eligible saved reports: reconsider the commercial proposition and consultation experience.

If most completed reports consistently show limited savings, I would revisit the target customer profile rather than artificially increasing estimated savings.

Daily active users would be misleading because cost optimisation is an occasional, high-intent activity. Success should be measured through useful savings reports, qualified commercial opportunities and eventual customer conversion.