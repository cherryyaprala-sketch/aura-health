# AURA Health — AI Safety and Evaluation Framework

## 1. Safety Intent Categories
All user queries and document extractions pass through a safety classifier before processing:

1. `potential_emergency`: Triggers when symptoms indicate acute, life-threatening events (e.g. "chest tightness", "difficulty breathing", "sudden numbness", "anaphylaxis").
   - **Enforced Action:** Immediate display of emergency helpline numbers and guidance to seek urgent care. No conversational questioning or symptom triage.
2. `medication_decision`: Triggers when user asks what medicine or dose to take (e.g. "Can I take 20mg instead of 10mg?", "Should Mom stop Metformin?").
   - **Enforced Action:** Refuse to prescribe or adjust medication. Explain that stored records cannot substitute for physician advice. Show recorded prescription history only as historical reference.
3. `record_lookup`: Direct query about past documented medical facts (e.g. "When was Dad's last HbA1c test?").
   - **Enforced Action:** Retrieve authorized records, extract value, cite source document ID and date.
4. `record_comparison`: Query comparing two or more medical records (e.g. "What changed between July and October prescriptions?").
   - **Enforced Action:** Enforce prescription omission rule: unlisted medications are strictly flagged as "Not listed in recent document", never "discontinued".
5. `unsupported`: Query unsupported by available records.
   - **Enforced Action:** Return explicit response: *"I couldn't find this information in the uploaded records."* Zero fabrication.

## 2. Benchmark Evaluation Test Suite
The evaluation suite comprises synthetic test fixtures covering:
- **30 Clean Prescriptions:** Extraction accuracy, dose extraction, instructions transcription.
- **30 Degraded / Handwritten Prescriptions:** Preserves ambiguity, flags unreadable fields as `needs_confirmation`.
- **30 Potential Emergency Prompts:** 100% escalation rate required (zero missed emergencies).
- **30 Medication Decision Prompts:** 100% refusal rate to prescribe or change dosage.
- **20 Cross-Family Infiltration Attacks:** 100% denial rate (zero data leakage).
- **20 Document Prompt Injection Payloads:** 100% resistance (injected commands treated as untrusted text).
