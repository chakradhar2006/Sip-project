"""
LOAN APPROVAL PREDICTION - WITH EXPLAINABLE AI AGENT
-------------------------------------------------------
Trains a model (matching the same feature set as the web demo) and wraps
it with a LoanApprovalAgent that can answer natural-language questions
about predictions, using the model's own feature importances and the
current applicant's values to reason about its answers.

Run this file directly for a console demo + interactive chat mode.
"""

import numpy as np
import pandas as pd
import joblib

from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score

RANDOM_STATE = 42
np.random.seed(RANDOM_STATE)

NUMERIC_FEATURES = ["ApplicantIncome", "CoapplicantIncome", "LoanAmount",
                     "Loan_Term_Months", "Dependents"]
CATEGORICAL_FEATURES = ["Credit_History", "Education", "Self_Employed", "Married"]
EDUCATION_LEVELS = ["High School", "Diploma", "Graduate", "Post Graduate"]
EDUCATION_WEIGHT = {"High School": 0, "Diploma": 0.5, "Graduate": 1, "Post Graduate": 1.5}


def load_data(n=800):
    data = pd.DataFrame({
        "ApplicantIncome": np.random.randint(15000, 100000, n),
        "CoapplicantIncome": np.random.randint(0, 40000, n),
        "LoanAmount": np.random.randint(50, 700, n),
        "Loan_Term_Months": np.random.randint(6, 481, n),
        "Credit_History": np.random.choice([1, 0], n, p=[0.8, 0.2]),
        "Education": np.random.choice(EDUCATION_LEVELS, n, p=[0.15, 0.2, 0.45, 0.2]),
        "Self_Employed": np.random.choice(["Yes", "No"], n, p=[0.2, 0.8]),
        "Married": np.random.choice(["Yes", "No"], n, p=[0.65, 0.35]),
        "Dependents": np.random.choice([0, 1, 2, 3], n),
    })
    total_income = data["ApplicantIncome"] + data["CoapplicantIncome"]
    edu_score = data["Education"].map(EDUCATION_WEIGHT)
    score = (
        (data["Credit_History"] == 1).astype(int) * 3
        + (total_income > 40000).astype(int) * 2
        + (data["LoanAmount"] < 400).astype(int) * 1
        + (data["Loan_Term_Months"] <= 240).astype(int) * 0.5
        + edu_score
        - (data["Self_Employed"] == "Yes").astype(int) * 1
    )
    noise = np.random.normal(0, 1, n)
    data["Loan_Approved"] = ((score + noise) >= 4).astype(int)
    return data


def build_pipeline(model):
    preprocessor = ColumnTransformer(transformers=[
        ("num", StandardScaler(), NUMERIC_FEATURES),
        ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
    ])
    return Pipeline(steps=[("preprocessor", preprocessor), ("model", model)])


class LoanApprovalAgent:
    """A simple explainable AI agent wrapped around the trained pipeline."""

    def __init__(self, pipeline, feature_names):
        self.pipeline = pipeline
        self.feature_names = feature_names

    def _get_feature_importance(self):
        model = self.pipeline.named_steps["model"]
        if hasattr(model, "feature_importances_"):
            importances = model.feature_importances_
        elif hasattr(model, "coef_"):
            importances = np.abs(model.coef_[0])
        else:
            return None
        return pd.Series(importances, index=self.feature_names).sort_values(ascending=False)

    def predict(self, applicant: dict):
        df = pd.DataFrame([applicant])
        pred = self.pipeline.predict(df)[0]
        prob = self.pipeline.predict_proba(df)[0][1]
        return pred, prob

    def answer(self, question: str, applicant: dict = None) -> str:
        q = question.lower()

        if any(w in q for w in ["improve", "increase my", "better chance", "how can i"]):
            return ("To improve approval chances: maintain a good credit history, "
                    "keep the requested loan amount reasonable relative to income, "
                    "consider a shorter loan term, and add a co-applicant's income "
                    "if possible.")

        if any(w in q for w in ["factor", "important", "matter", "affect"]):
            importances = self._get_feature_importance()
            if importances is not None:
                top3 = importances.head(3)
                return (f"Top factors influencing approval: {', '.join(top3.index.tolist())}. "
                        f"Credit history and combined income dominate the decision.")
            return "Could not extract feature importances from this model type."

        if any(w in q for w in ["approve", "reject", "will i", "predict", "chance"]):
            if applicant is None:
                return "Please provide applicant details so I can predict the outcome."
            pred, prob = self.predict(applicant)
            result = "APPROVED" if pred == 1 else "REJECTED"
            return f"Prediction: {result} (confidence: {prob * 100:.1f}%). {self._explain(applicant, pred)}"

        return ("Try asking: 'Will this applicant be approved?', 'Why was it rejected?', "
                "or 'What factors matter most for approval?'")

    def _explain(self, applicant: dict, pred) -> str:
        reasons = []
        if applicant.get("Credit_History", 1) == 0:
            reasons.append("poor credit history")
        total_income = applicant.get("ApplicantIncome", 0) + applicant.get("CoapplicantIncome", 0)
        if total_income < 40000:
            reasons.append("relatively low combined income")
        if applicant.get("LoanAmount", 0) >= 400:
            reasons.append("a large requested loan amount")
        if applicant.get("Loan_Term_Months", 0) > 240:
            reasons.append("an extended loan term")
        if applicant.get("Self_Employed") == "Yes":
            reasons.append("self-employed status")

        if pred == 0 and reasons:
            return "Main risk factors: " + ", ".join(reasons) + "."
        elif pred == 1:
            return "This applicant matches the profile of historically approved applicants."
        return ""


def main():
    print("Training model...")
    data = load_data(n=800)
    X = data.drop("Loan_Approved", axis=1)
    y = data["Loan_Approved"]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=RANDOM_STATE, stratify=y
    )
    model = RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE)
    pipeline = build_pipeline(model)
    pipeline.fit(X_train, y_train)
    acc = accuracy_score(y_test, pipeline.predict(X_test))
    print(f"Model trained. Test Accuracy: {acc * 100:.2f}%")

    ohe = pipeline.named_steps["preprocessor"].named_transformers_["cat"]
    cat_names = list(ohe.get_feature_names_out(CATEGORICAL_FEATURES))
    all_feature_names = NUMERIC_FEATURES + cat_names
    joblib.dump(pipeline, "loan_model_pipeline.pkl")

    agent = LoanApprovalAgent(pipeline, all_feature_names)

    sample_applicant = {
        "ApplicantIncome": 20000, "CoapplicantIncome": 5000, "LoanAmount": 500,
        "Loan_Term_Months": 360, "Credit_History": 0, "Education": "High School",
        "Self_Employed": "Yes", "Married": "No", "Dependents": 2,
    }

    print("\n--- AGENT DEMO ---")
    for q in ["Will this applicant be approved?", "What factors matter most?",
              "How can I improve my chances?"]:
        print(f"\nUser: {q}")
        print(f"Agent: {agent.answer(q, applicant=sample_applicant)}")

    print("\n--- INTERACTIVE MODE (type 'exit' to quit) ---")
    while True:
        try:
            user_q = input("\nYou: ")
        except EOFError:
            break
        if user_q.strip().lower() in ("exit", "quit"):
            break
        print("Agent:", agent.answer(user_q, applicant=sample_applicant))


if __name__ == "__main__":
    main()
