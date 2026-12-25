<img src="frontend/assets/favicon.svg" alt="PRAMAANIK logo" width="96" height="96">

# PRAMAANIK

A prototype for following government scheme money from sanction to the last recipient. Treasury staff record payments, auditors hold the ones that look wrong, and anyone can trace a payment. This repository holds a browser demo of the three portals, Solidity contracts that model the same rules, and some supporting services.

It is a demonstration project. It is not deployed for any government body, is not affiliated with or endorsed by one, and has had no security audit or compliance review. All names, schemes, places and amounts in the demo are invented.

![Landing page](docs/screenshots/landing.png)

## The demo

The demo in `frontend/` is plain HTML, CSS and JavaScript with no build step.

What works, in your browser:

- Choose Admin, Auditor or Citizen. This only sets a role in `localStorage`; there is no account and nothing is protected.
- One shared sample ledger. An admin places a hold on a case, the citizen's trace shows the payment on hold, the auditor releases it, and the payment goes back to the state it was in. All of it survives a reload. "Reset sample" in the page banner restores the starting data.
- New payments (the demo asks for a second officer above Rs 50 lakh, a setting of the demo), signatures, grievances and replies.
- A public trace for every payment, a schemes page, and a record check. The check recomputes SHA-256 Merkle roots over the sample records in the browser, and a changed record visibly breaks the root.

What is sample:

- The data is generated in `frontend/js/seed.js`, with dates set relative to the day you open it.
- Nothing is written to a blockchain, no bank, tax or land record is contacted, and no model scores the payments. Risk scores and check results are fixed values.

| Admin ledger | Auditor case file |
|---|---|
| ![Admin ledger](docs/screenshots/admin-ledger.png) | ![Auditor case file](docs/screenshots/auditor-case.png) |

![Citizen receipt trail](docs/screenshots/citizen-trace.png)

### Run it

Requires Node 20 or later.

```bash
npm start            # http://127.0.0.1:4102
npm test             # unit tests
npx playwright install chromium
npm run test:e2e     # browser tests at desktop and phone width
```

`scripts/serve.js` applies the same rules as `vercel.json` (clean URLs, custom 404, headers), so a page that works there works on the host. It listens on 127.0.0.1 unless `HOST` is set.

## Smart contracts

Sources are in `contracts/src` (Solidity 0.8.24, OpenZeppelin upgradeable). `script/Deploy.s.sol` deploys the first eight behind UUPS proxies.

| Contract | What the code does |
|---|---|
| `SchemeRegistry` | Registers schemes and rejects a disbursement if the scheme is not active or the amount would exceed its budget. An auditor can freeze a scheme and only an auditor can lift that freeze. |
| `FundFlow` | Admins create disbursements, and the receiver's government level must be below the sender's. A stage table limits transitions. Amounts above Rs 5 crore (`MULTISIG_THRESHOLD`) must start at Sanctioned and need approval from two admins other than the creator. Oracles can flag a record, auditors can freeze it, and clearing a flag restores the stage it came from. GST, bank and geotag results are stored as supplied and not enforced. |
| `AccessGovernance` | Registry of DID strings, credential hashes and roles, with deactivation. The other contracts keep their own roles and do not consult it. |
| `AnomalyOracle` | Stores model hashes and predictions. Needs an external proof verifier that is not in this repository, so submissions revert until one is set. A failed flag call emits `FlagFailed`. |
| `BatchVerifier` | Stores Merkle roots of proof batches and checks inclusion. Without a verifier address a batch stays unverified until `setBatchVerifier` is called. |
| `Anchor` | Stores Merkle checkpoints and records references to publications on other chains. |
| `ConstitutionalCompliance` | Holds five rule labels. An authorised account records violations and escalations by hand. Nothing is checked automatically. |
| `GrievancePortal` | Filing, acknowledgement, review, resolution and escalation of grievances. Assisted filing stores a nullifier without verifying a zero-knowledge proof. |
| `GrievancePaymaster` | Stub, not deployed. It approves every sponsorship request. Do not fund it. |

### Build and test

Requires [Foundry](https://book.getfoundry.sh/). Libraries are not vendored; `remappings.txt` is committed.

```bash
cd contracts
forge install --no-git foundry-rs/forge-std@v1.9.7 \
  OpenZeppelin/openzeppelin-contracts@v5.1.0 \
  OpenZeppelin/openzeppelin-contracts-upgradeable@v5.1.0
forge test
```

Set `PRIVATE_KEY` and `BESU_RPC_URL`, then `forge script script/Deploy.s.sol --broadcast --rpc-url $BESU_RPC_URL` from `contracts/` to deploy. `script/SeedDemo.s.sol` adds sample records afterwards and reads the contract addresses from environment variables.

### Local chain

`docker-compose.yml` describes a four-validator Hyperledger Besu QBFT network (chain ID 1337) with the services, IPFS, Neo4j, Redis, Prometheus and Grafana, plus the static demo as `web`. Validator keys are not stored in the repository. Generate them first:

```bash
node scripts/gen-besu-config.js
cp .env.example .env     # fill in the required passwords
docker compose --env-file besu-config/bootnode.env --env-file besu-config/deployer.env --env-file .env up --build
```

The script writes fresh node keys, a genesis file with a funded deployer account, and two env files, all git-ignored. Only the demo (`web`) and the Besu nodes have been started in the checks for this repository; the other services are described below as the code reads, not as run.

## Anomaly model

`services/gnn/main.py` defines a relational graph convolutional network with PyTorch Geometric: three `RGCNConv` layers, 16 input features, 64 hidden units, five relation types, batch normalisation after the first two layers, dropout 0.3 and a sigmoid output.

No model checkpoint is committed. Unless `MODEL_CHECKPOINT` points to one, the service trains on synthetic data at startup, and the accuracy it logs is measured on the training data. The explanation text is chosen from preset strings by score, so it is not evidence that a particular pattern was found.

Held-out results from [`services/gnn/eval/results.json`](services/gnn/eval/results.json), produced by [`rgcn_heldout_eval.py`](services/gnn/eval/rgcn_heldout_eval.py) (5 seeds, 70/15/15 split):

| Metric | Mean | Std |
|---|---|---|
| Precision | 0.935 | 0.050 |
| Recall | 0.973 | 0.014 |
| F1 | 0.953 | 0.028 |
| ROC-AUC | 0.999 | 0.001 |

The data is synthetic and the evaluation is transductive, so these numbers show the pipeline learns the generator's signal and say nothing about real disbursement data. See the [evaluation notes](services/gnn/eval/README.md).

## Other services

| Path | State |
|---|---|
| `services/oracle` | Express endpoints for GST, bank-account and geotag checks. Without API settings they return mock answers. Not verified against any real service. |
| `services/zkml` | Redis worker and HTTP API that call EZKL. No ONNX model is committed. `DEMO_MODE=true` returns placeholder bytes, not a proof. |
| `services/anchor` | Publishes checkpoint events to mirror contracts on Polygon Amoy and Sepolia. The mirror contracts are not in this repository. |
| `services/storage` | Encrypts uploads with AES-256-GCM and stores them on IPFS. Metadata is held in memory. |
| `services/common/kms.ts` | Key-provider scaffolding. The AWS KMS signing path is not implemented. |
| `apps/web` | An earlier Next.js version of the portals. It is not the deployed demo and is not built in CI. |

## Repository layout

```
frontend/       the browser demo (deployed by vercel.json)
scripts/        local server, Besu config generator
tests/          unit tests and browser tests
contracts/      Solidity sources, tests and scripts
services/       gnn, zkml, oracle, anchor, storage, common
apps/web/       earlier Next.js portals
besu-config/    genesis template (keys are generated)
docs/           notes and screenshots
```

## Design documents

[Architecture](ARCHITECTURE.md), [security notes](SECURITY.md), [research report](RESEARCH_REPORT.md), [judges' document](PRAMAANIK_JUDGES_DOCUMENT.md), [threat model](docs/threat-model.md), [DPDP notes](docs/dpdp-compliance.md), [disaster recovery](docs/disaster-recovery.md) and [demo script](docs/demo-script.md).

These describe design intent and were not checked against the code. Where they differ from the code, the code is accurate. Nothing in them is a certification or a statement of legal or regulatory compliance.

## Team

Built by Harctik and team for the Cybersecurity & Blockchain track, Problem Statement 1: Public Fund Flow Tracking.

## License

[Apache License 2.0](LICENSE).
