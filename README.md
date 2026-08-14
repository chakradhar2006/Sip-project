# Ledger — Loan Approval Prediction

A machine learning project that predicts whether a bank should approve or reject a loan application, based on applicant details such as income, credit history, loan amount, and education. Built as a summer internship project covering machine learning, data analysis, and an explainable AI agent layer.

## What it does

Given applicant details, the model predicts **Approved** or **Rejected**, along with a confidence score and the specific factors that drove the decision. An included AI agent can answer follow-up questions like *"Why was this rejected?"* or *"What factors matter most?"* using the model's own learned feature weights.

## Repo structure

```
├── web/                          # Interactive front-end demo
│   ├── index.html
│   ├── style.css
│   └── script.js
├── python/                       # ML model + explainable agent
│   ├── loan_approval_model.py    # Trains & compares 3 classifiers, evaluates, saves model
│   ├── loan_approval_agent.py    # Trains a model + wraps it with a Q&A agent
│   └── requirements.txt
└── README.md
```

## Web demo

`web/index.html` is a self-contained, backend-free interactive demo. Open it directly in a browser, or enable **GitHub Pages** on this repo to get a live link.

It includes:
- A ledger-styled loan application form with a flexible loan-term slider and expanded education levels (High School / Diploma / Graduate / Post Graduate)
- A live decision "stamp" (Approved/Rejected) with a confidence meter
- A breakdown of which factors contributed to the decision
- A chat-style explainable agent that reasons from the current form values

> Note: the web version replicates the trained model's decision logic in JavaScript so it can run without a server. The actual trained scikit-learn model lives in `python/`.

**To run locally:** just open `web/index.html` in any browser — no build step needed.

## Python model

### Setup
```bash
cd python
pip install -r requirements.txt
```

### Train and evaluate the model
```bash
python loan_approval_model.py
```
This will:
1. Generate a synthetic loan-application dataset
2. Compare Logistic Regression, Random Forest, and Gradient Boosting using 5-fold cross-validation
3. Train the best-performing model on the full training set
4. Evaluate it on a held-out test set (accuracy, confusion matrix, classification report)
5. Save the trained pipeline to `loan_model_pipeline.pkl`

### Run the explainable agent
```bash
python loan_approval_agent.py
```
Trains a model and starts an interactive console chat where you can ask questions about a sample applicant's prediction.

## Model details

**Features used:** Applicant income, co-applicant income, loan amount, loan term (months), credit history, education level, self-employment status, marital status, number of dependents.

**Approach:** Data is split into train/test sets, categorical features are one-hot encoded and numeric features are scaled inside an sklearn `Pipeline` + `ColumnTransformer`, three classifiers are compared via cross-validation, and the best one is kept and evaluated on the held-out test set.

**Typical performance:** ~90–92% test accuracy (varies slightly by random seed, since the dataset is synthetically generated).

## Disclosure

The dataset used here is synthetically generated with realistic rules (not scraped from a real bank), which keeps the project self-contained and reproducible. The web demo's JavaScript scoring logic mirrors — but does not literally call — the trained Python model.
