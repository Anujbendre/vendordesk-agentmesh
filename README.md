[ Start: User Enters Procurement Requirement ]
  (Item, Quantity, Budget INR, Deadline Days, GST %, Optional LLM Key)
                       │
                       ▼
      ┌────────────────┴────────────────┐
      ▼                                 ▼
[ Supplier A Agent ]             [ Supplier B Agent ]
  Generates Quote A               Generates Quote B
  (Unit Rate & Delivery)          (Unit Rate & Delivery)
      └────────────────┬────────────────┘
                       ▼
          [ GST / Budget Policy Agent ]
   Validates Subtotal + GST, Budget Cap & Deadline
                       │
                       ▼
               [ AI/ML Engine ]
  Computes Risk Score (0–100) & Price Anomaly Flag
  Generates Executive Summary (LLM or Rule-Based)
                       │
                       ▼
       [ Parallel Save to MongoDB Atlas ]
   ┌───────────────────┼───────────────────┐
   ▼                   ▼                   ▼
requests          agent_logs        purchase_orders
   └───────────────────┼───────────────────┘
                       ▼
          [ 4-Tab Dashboard Updated ]
  User reviews Quotes, ML Insights & PO Draft
                       │
                       ▼
     [ User Action: Approve / Reject / Revise ]
     