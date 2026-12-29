# VendorDesk AgentMesh

**Autonomous Multi-Agent B2B Procurement Automation Platform**  
Built with **React (Vite)**, **Django**, **Python AI/ML Risk & Anomaly Scoring**, and **MongoDB Atlas**.

---

## 1. About the Project

Traditional B2B procurement is slow, manual, and error-prone. Teams spend hours collecting quotes from multiple suppliers, verifying GST calculations, checking budget and delivery deadlines, assessing vendor risk, and drafting Purchase Orders (POs).

**VendorDesk AgentMesh** automates this entire workflow end-to-end using a coordinated **multi-agent architecture**. With a single click, specialized agents fetch competing quotes, enforce GST/budget/deadline policies, compute ML-based risk and price-anomaly scores, generate a PO draft, and persist the complete audit trail in **MongoDB Atlas**.

### Key Highlights
- **Multi-Agent Orchestration:** Coordinated Supplier A, Supplier B, GST/Budget Policy, and AI/ML Evaluation agents.
- **Agent Discovery:** Exposes a `/agents.json` manifest describing the agent network and its capabilities.
- **AI/ML Explainability:** Visual Risk Score meter (0–100), Price Anomaly detection badge, and plain-English vendor recommendation summary.
- **Optional LLM + Safe Fallback:** Accepts an optional user-supplied LLM API key, and automatically falls back to a deterministic rule-based summary engine when no key is provided.
- **Live Cloud Database Persistence:** Every request, step-by-step agent log, and PO draft is saved in MongoDB Atlas (`vendordesk_agentmesh`).
- **Interactive 4-Tab Dashboard:** Clean, clickable UI designed for clarity, demo readiness, and auditability.

---

## 2. System Architecture

```mermaid
flowchart TB
    subgraph Frontend["React / Vite Frontend (4-Tab Dashboard)"]
        UI1[Run Procurement]
        UI2[Quote & AI/ML Analysis]
        UI3[PO Draft & Approval]
        UI4[Agent Mesh & Logs]
    end

    subgraph Backend["Django Backend API (Python)"]
        subgraph Agents["1. Agent Layer"]
            SA[POST /api/agents/supplier-a]
            SB[POST /api/agents/supplier-b]
            PA[POST /api/agents/policy-check]
        end

        subgraph ML["2. AI/ML & Summary Engine"]
            MLE[POST /api/ml/evaluate/]
            LLM[Optional LLM Key / Rule-Based Fallback]
        end

        subgraph Persistence["3. Thread-Safe PyMongo Layer"]
            SR[POST /api/requests/save/]
            SL[POST /api/logs/save/]
            SP[POST /api/po/save/]
        end
    end

    subgraph DB["MongoDB Atlas (vendordesk_agentmesh)"]
        C1[(requests)]
        C2[(agent_logs)]
        C3[(purchase_orders)]
    end

    Frontend -->|REST API / JSON| Agents
    Agents --> ML
    MLE --> LLM
    ML --> Persistence
    SR --> C1
    SL --> C2
    SP --> C3


![VendorDesk AgentMesh Workflow](doc/workflow.png)