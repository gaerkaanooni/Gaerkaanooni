# Learn guides: legal content for review

Reviewer: Ananya Mukherjee.
Status: not yet reviewed (`reviewed: false` in `apps/web/src/lib/learn.ts`). Once a guide is set to `reviewed: true`, its page shows "Reviewed by Ananya Mukherjee, a practising lawyer" (the `REVIEWER` constant); confirm with her that she is content to be named.
Statements were checked against the listed sources on 8 December 2026. A lawyer should confirm each claim, then set `reviewed: true`.
Every guide page shows "Last checked: 8 December 2026" and the standing note "This is general information, not legal advice. Laws and their exceptions vary. Speak to a lawyer about your own situation."

## 1. How a matter reaches court (`how-a-matter-reaches-court`)
Platform process only. No legal claim. Built from `MATTER_ROAD` and `stageGuide` in `packages/domain/src/stage-guide.ts`.
Source: none (platform process).
Claim to confirm: "Urgent orders can come in days. A full hearing can take months or years." (general statement, no source).

## 2. You may be entitled to a free lawyer (`free-legal-aid`)
Sources: NALSA, Legal aid (https://nalsa.gov.in/legal-aid/); NALSA, Frequently asked questions (https://nalsa.gov.in/faqs/).

| Claim | Source |
| --- | --- |
| Under the Legal Services Authorities Act, 1987, free legal services are available to: women and children; members of Scheduled Castes and Scheduled Tribes; persons with disabilities; people in custody; industrial workmen; victims of trafficking or forced labour; victims of a mass disaster, ethnic violence, caste atrocity, flood, drought, earthquake or industrial disaster | NALSA Legal aid |
| Anyone whose yearly income is below the limit set by their state; in most states this is 3,00,000 rupees; some states set a lower limit | NALSA Legal aid / FAQ |
| A woman qualifies whatever her income | NALSA Legal aid |
| The authority must be satisfied that you have a genuine case | NALSA Legal aid |
| Covers a lawyer, court and process fees, and the cost of preparing and copying documents | NALSA Legal aid |
| Applies to civil and criminal matters, from the first court up to the Supreme Court; you pay nothing | NALSA Legal aid |
| NALSA helpline 15100 | NALSA FAQ |
| Apply at the Legal Services Authority at the district court; staff or a paralegal volunteer can help, even if you cannot write | NALSA FAQ |
| Apply on plain paper by hand or post; apply online on the NALSA website; no fee to apply | NALSA FAQ |

## 3. If your home or shop faces demolition (`if-your-home-faces-demolition`)
Source: Supreme Court Observer, report on the 13 November 2024 judgment (https://www.scobserver.in/journal/bulldozer-demolitions-remind-of-a-lawless-ruthless-state-of-affairs-declares-supreme-court-as-it-issues-pan-india-guidelines/).

| Claim | Source |
| --- | --- |
| On 13 November 2024 the Supreme Court set rules that authorities across India must follow before demolishing a structure they say is unauthorised | SC Observer |
| Written notice with at least 15 days to respond, or the period in the local municipal law, whichever is longer; time runs from receipt | SC Observer |
| Notice sent by registered post and fixed to the outside of the building | SC Observer |
| Notice states the violation and grounds, the date of a personal hearing and who will hear | SC Observer |
| A personal hearing must be given | SC Observer |
| Final order must give reasons, including why demolition is the only option | SC Observer |
| After the final order, no demolition for 15 days, to allow appeal or removal | SC Observer |
| Demolition must be recorded on video | SC Observer |
| Officials who break the rules can be held in contempt and made to pay personally | SC Observer |
| Exceptions: unauthorised structure on public land such as a road, street, footpath, land next to a railway line, or a river or water body; or where a court has ordered the demolition | SC Observer |
| Legal aid helpline 15100 | NALSA FAQ (see guide 2) |

## 4. If someone is arrested (`if-someone-is-arrested`)
Sources: Constitution of India, Article 22 (https://www.constitutionofindia.net/articles/article-22-protection-against-arrest-and-detention-in-certain-cases/); NALSA, Legal aid (https://nalsa.gov.in/legal-aid/).

| Claim | Source |
| --- | --- |
| The person must be told the reason for the arrest as soon as possible | Article 22 |
| Right to consult and be defended by a lawyer of their choice | Article 22 |
| Must be brought before the nearest magistrate within 24 hours, excluding travel time; custody beyond that needs a magistrate's order | Article 22 |
| These protections do not cover a person held under a preventive detention law, or an enemy alien | Article 22 |
| A person in custody is entitled to free legal aid; helpline 15100 | NALSA Legal aid |

## Glossary
The definitions in `apps/web/src/lib/glossary.ts` are plain-language descriptions, not legal definitions. A lawyer should confirm "Stay", "Writ petition", "Public interest litigation (PIL)", "Petition", "Filing" and "Respondent".

## Other statements on the site that a lawyer should confirm
- FAQ: "The government provides free legal aid to many people, including all women and children, and anyone under their state's income limit." (NALSA Legal aid)
- About page tiles: "Your right to go straight to the Supreme Court when a fundamental right is violated." (Article 32) and "The power of every High Court to order the government to act lawfully." (Article 226)
