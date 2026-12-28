# Walkthrough of the browser demo

About five minutes. No set-up beyond `npm start` (or the hosted copy). All data is sample data and every name is invented. Nothing here touches a blockchain, a bank or a model; say so if asked.

Before you start, press "Reset sample" in the page banner so the ledger is in its starting state.

## 1. The landing page (30 seconds)

Scroll the page. A thread of money leaves a sanction and splits into payments. Five slips of Rs 49.8 lakh sit just under the dashed Rs 50 lakh line. That is the case the rest of the walkthrough follows. With reduced motion turned on in the operating system the thread is shown already drawn.

## 2. Admin: the sanction ledger (1 minute)

Choose Enter as Admin.

- The ledger lists schemes with the amount sanctioned, released and still held.
- Open Register and find PMT-1101 to PMT-1105: five payments to three vendors, queued within five hours of each other, each under the Rs 50 lakh line.
- Open a queued payment from the register and choose Place a hold, or use Flags. FLAG-001 is the split pattern. The held payments show a clamp and an ON HOLD stamp.

## 3. Citizen: the receipt trail (1 minute)

Choose Enter as Citizen, or open `/citizen/trace?id=PMT-1101`. This page is public.

- The payment is shown as a receipt trail from sanction to payee, and it now reads "On hold".
- Open another payment (for example PMT-2001) to see a completed trail.
- Open Verify. The sample records are sealed in batches with a SHA-256 Merkle root computed in your browser. Change one record and the root visibly breaks. The page labels this as a sample.

## 4. Auditor: the case file (1 minute)

Choose Enter as Auditor.

- The case file for FLAG-001 lists the five payments and the reason it was raised.
- Open Frozen. The hold from step 2 is listed, and the totals equal the rows. Release it.
- Return to the citizen trace. The payment is back in the state it was in before the hold.

Reload at any point: holds, releases, grievances and new payments are kept in the browser until you press Reset sample.

## 5. A payment that needs two signatures (30 seconds)

As Admin, open PMT-3004 in the register (the quarterly health pool release, Rs 55 lakh). It is above the Rs 50 lakh line, so it waits for a second officer. Choose Sign as second officer and it becomes paid. FLAG-003 describes the same rule.

## 6. Grievances (30 seconds)

As Admin, open Grievances and reply to GRV-001. As Citizen, open Grievances to see the reply.

## What to say if asked

- The Rs 50 lakh line is a setting of this demo, not a government rule. The contract in this repository uses a different figure (Rs 5 crore, `FundFlow.MULTISIG_THRESHOLD`) for its two-admin approval.
- Risk scores and check results in the demo are fixed sample values. No model scores payments here. The model code in `services/gnn` is separate and has only been evaluated on synthetic data (see the README).
- The contracts have tests (`forge test` in `contracts/`) but have not been audited and are not connected to the browser demo.
