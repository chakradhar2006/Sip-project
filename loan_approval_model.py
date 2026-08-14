"""
LOAN APPROVAL PREDICTION - CORE MODEL (matches the web demo's feature set)
---------------------------------------------------------------------------
Trains and compares multiple classifiers on a synthetic loan-application
dataset, selects the best one via cross-validation, evaluates it, and
saves the trained pipeline to disk.

Education levels and loan term now match the web demo exactly:
    Education:  High School, Diploma, Graduate, Post Graduate
    Loan term:  any value in months (6-480), not a fixed set of options
"""

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import joblib

from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, classification_report

RANDOM_STATE = 42
np.random.seed(RANDOM_STATE)

NUMERIC_FEATURES = ["ApplicantIncome", "CoapplicantIncome", "LoanAmount",
                     "Loan_Term_Months", "Dependents"]
CATEGORICAL_FEATURES = ["Credit_History", "Education", "Self_Employed", "Married"]

EDUCATION_LEVELS = ["High School", "Diploma", "Graduate", "Post Graduate"]
EDUCATION_WEIGHT = {"High School": 0, "Diploma": 0.5, "Graduate": 1, "Post Graduate": 1.5}


# ---------------------------------------------------------
# 1. DATA
# ---------------------------------------------------------
def load_data(n=800):
    data = pd.DataFrame({
        "ApplicantIncome": np.random.randint(15000, 100000, n),
        "CoapplicantIncome": np.random.randint(0, 40000, n),
        "LoanAmount": np.random.randint(50, 700, n),
        "Loan_Term_Months": np.random.randint(6, 481, n),          # flexible, any value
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


# ---------------------------------------------------------
# 2. MAIN WORKFLOW
# ---------------------------------------------------------
def main():
    print("=" * 60)
    print("STEP 1: LOAD DATA")
    print("=" * 60)
    data = load_data(n=800)
    print(f"Dataset shape: {data.shape}")
    print(data.head())

    X = data.drop("Loan_Approved", axis=1)
    y = data["Loan_Approved"]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=RANDOM_STATE, stratify=y
    )

    print("\n" + "=" * 60)
    print("STEP 2: COMPARE MODELS (5-fold Cross-Validation)")
    print("=" * 60)
    candidates = {
        "Logistic Regression": LogisticRegression(max_iter=1000),
        "Random Forest": RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE),
        "Gradient Boosting": GradientBoostingClassifier(random_state=RANDOM_STATE),
    }
    results = {}
    for name, model in candidates.items():
        pipe = build_pipeline(model)
        scores = cross_val_score(pipe, X_train, y_train, cv=5, scoring="accuracy")
        results[name] = scores.mean()
        print(f"{name:22s} -> CV Accuracy: {scores.mean() * 100:.2f}% (+/- {scores.std() * 100:.2f}%)")

    best_name = max(results, key=results.get)
    print(f"\nBest model selected: {best_name}")

    print("\n" + "=" * 60)
    print("STEP 3: TRAIN FINAL MODEL & EVALUATE")
    print("=" * 60)
    final_pipeline = build_pipeline(candidates[best_name])
    final_pipeline.fit(X_train, y_train)
    y_pred = final_pipeline.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    print(f"Test Accuracy: {acc * 100:.2f}%")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=["Rejected", "Approved"]))

    cm = confusion_matrix(y_test, y_pred)
    plt.figure(figsize=(5, 4))
    sns.heatmap(cm, annot=True, fmt="d", cmap="Blues",
                xticklabels=["Rejected", "Approved"], yticklabels=["Rejected", "Approved"])
    plt.title(f"Confusion Matrix - {best_name}")
    plt.xlabel("Predicted"); plt.ylabel("Actual")
    plt.tight_layout()
    plt.savefig("confusion_matrix.png", dpi=150)
    print("\nConfusion matrix saved as confusion_matrix.png")

    joblib.dump(final_pipeline, "loan_model_pipeline.pkl")
    print("Trained pipeline saved as loan_model_pipeline.pkl")

    print("\n" + "=" * 60)
    print("STEP 4: PREDICT FOR A NEW APPLICANT")
    print("=" * 60)
    new_applicant = pd.DataFrame([{
        "ApplicantIncome": 55000,
        "CoapplicantIncome": 10000,
        "LoanAmount": 200,
        "Loan_Term_Months": 360,
        "Credit_History": 1,
        "Education": "Graduate",
        "Self_Employed": "No",
        "Married": "Yes",
        "Dependents": 1,
    }])
    pred = final_pipeline.predict(new_applicant)[0]
    prob = final_pipeline.predict_proba(new_applicant)[0][1]
    print(f"Prediction: {'APPROVED' if pred == 1 else 'REJECTED'}  |  Probability: {prob * 100:.2f}%")

    print("\n" + "=" * 60)
    print("DONE")
    print("=" * 60)


if __name__ == "__main__":
    main()
