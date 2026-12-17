"""
Train ChronoHealth's baseline Machine Learning models (Intensity Ridge Regressor
and Flare-Up Logistic Classifier) using 5-fold cross-validation, then export
the learned parameters and validation metrics for in-browser inference and
personalized transfer-learning fine-tuning.
"""

from __future__ import annotations

import json
import math
import pathlib
import random

SEED = 20261217
NUM_SAMPLES = 2400
N_FOLDS = 5

FEATURE_NAMES = [
    "sleep_hours",
    "sleep_deficit",
    "mood_score",
    "recent_avg_intensity",
    "intensity_momentum",
    "stress_score",
    "caffeine_score",
    "activity_score",
    "is_evening_or_night",
    "is_weekend",
]

FEATURE_LABELS = {
    "sleep_hours": "Sleep duration (hrs)",
    "sleep_deficit": "Sleep deficit vs usual",
    "mood_score": "Mood wellbeing (1-5)",
    "recent_avg_intensity": "Recent 3-day avg intensity",
    "intensity_momentum": "Symptom upward trend",
    "stress_score": "Stress level (1-3)",
    "caffeine_score": "Caffeine intake (0-2)",
    "activity_score": "Physical activity (1-3)",
    "is_evening_or_night": "Evening / night timing",
    "is_weekend": "Weekend pattern",
}

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
OUT_PATH = ROOT_DIR / "client" / "src" / "ml" / "pretrainedModel.json"
OUT_JS_PATH = ROOT_DIR / "client" / "src" / "ml" / "pretrainedModel.js"


def _sigmoid(z: float) -> float:
    if z >= 35:
        return 1.0 - 1e-15
    if z <= -35:
        return 1e-15
    return 1.0 / (1.0 + math.exp(-z))


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def generate_training_dataset(n: int = NUM_SAMPLES, seed: int = SEED):
    """Generate a realistic longitudinal symptom & lifestyle dataset."""
    rng = random.Random(seed)
    rows = []
    targets_intensity = []
    targets_flare = []

    for _ in range(n):
        usual_sleep = rng.uniform(6.5, 8.5)
        sleep_hours = _clamp(rng.gauss(6.7, 1.45), 2.5, 11.0)
        sleep_deficit = max(0.0, usual_sleep - sleep_hours)

        mood_score = float(rng.choices([1, 2, 3, 4, 5], weights=[14, 22, 30, 22, 12])[0])
        stress_score = float(rng.choices([1, 2, 3], weights=[25, 45, 30])[0])
        caffeine_score = float(rng.choices([0, 1, 2], weights=[30, 45, 25])[0])
        activity_score = float(rng.choices([1, 2, 3], weights=[28, 46, 26])[0])
        recent_avg_intensity = _clamp(rng.gauss(4.8, 2.0), 1.0, 9.8)
        intensity_momentum = _clamp(rng.gauss(0.0, 1.4), -4.0, 4.0)
        is_evening_or_night = float(rng.choices([0, 1], weights=[55, 45])[0])
        is_weekend = float(rng.choices([0, 1], weights=[71, 29])[0])

        # Underlying clinical signal + non-linear interactions + physiological noise
        raw_intensity = (
            3.25
            + 0.42 * recent_avg_intensity
            + 0.48 * sleep_deficit
            - 0.14 * (sleep_hours - 7.0)
            - 0.46 * (mood_score - 3.0)
            + 0.58 * (stress_score - 2.0)
            + 0.34 * intensity_momentum
            + 0.25 * caffeine_score * (1.0 if sleep_deficit > 1.0 else 0.4)
            - 0.22 * (activity_score - 2.0)
            + 0.28 * is_evening_or_night
            - 0.18 * is_weekend
            + rng.gauss(0.0, 0.85)
        )
        intensity = round(_clamp(raw_intensity, 1.0, 10.0), 2)
        flare = 1 if intensity >= 6.8 else 0

        rows.append([
            round(sleep_hours, 2),
            round(sleep_deficit, 2),
            mood_score,
            round(recent_avg_intensity, 2),
            round(intensity_momentum, 2),
            stress_score,
            caffeine_score,
            activity_score,
            is_evening_or_night,
            is_weekend,
        ])
        targets_intensity.append(intensity)
        targets_flare.append(flare)

    return rows, targets_intensity, targets_flare


def fit_standard_scaler(x_rows: list[list[float]]):
    n = len(x_rows)
    d = len(x_rows[0])
    means = [sum(row[j] for row in x_rows) / n for j in range(d)]
    stds = []
    for j in range(d):
        var = sum((row[j] - means[j]) ** 2 for row in x_rows) / n
        stds.append(math.sqrt(var) if var > 1e-12 else 1.0)
    return means, stds


def transform_scaler(x_rows: list[list[float]], means: list[float], stds: list[float]):
    return [
        [(row[j] - means[j]) / stds[j] for j in range(len(means))]
        for row in x_rows
    ]


def solve_linear_system(matrix: list[list[float]], rhs: list[float]) -> list[float]:
    """Solve Ax = b via Gaussian elimination with partial pivoting."""
    n = len(rhs)
    aug = [matrix[i][:] + [rhs[i]] for i in range(n)]

    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(aug[r][col]))
        aug[col], aug[pivot] = aug[pivot], aug[col]
        denom = aug[col][col]
        if abs(denom) < 1e-12:
            denom = 1e-12
        for j in range(col, n + 1):
            aug[col][j] /= denom
        for r in range(n):
            if r != col and abs(aug[r][col]) > 1e-15:
                factor = aug[r][col]
                for j in range(col, n + 1):
                    aug[r][j] -= factor * aug[col][j]

    return [aug[i][n] for i in range(n)]


def fit_ridge_regression(
    x_scaled: list[list[float]], y: list[float], l2_alpha: float = 12.0
) -> tuple[float, list[float]]:
    """Closed-form Ridge Regression (intercept unpenalized)."""
    n = len(x_scaled)
    d = len(x_scaled[0])
    # Augment with bias column at index 0
    dim = d + 1
    xtx = [[0.0] * dim for _ in range(dim)]
    xty = [0.0] * dim

    for row, target in zip(x_scaled, y):
        aug = [1.0] + row
        for i in range(dim):
            xty[i] += aug[i] * target
            for j in range(dim):
                xtx[i][j] += aug[i] * aug[j]

    for j in range(1, dim):
        xtx[j][j] += l2_alpha

    params = solve_linear_system(xtx, xty)
    return params[0], params[1:]


def predict_ridge(x_scaled: list[list[float]], bias: float, weights: list[float]) -> list[float]:
    preds = []
    for row in x_scaled:
        val = bias + sum(w * x for w, x in zip(weights, row))
        preds.append(_clamp(val, 1.0, 10.0))
    return preds


def fit_logistic_regression(
    x_scaled: list[list[float]],
    y: list[int],
    l2_alpha: float = 0.02,
    lr: float = 0.15,
    epochs: int = 450,
) -> tuple[float, list[float]]:
    """Fit L2-regularized Logistic Regression via batch gradient descent."""
    n = len(x_scaled)
    d = len(x_scaled[0])
    bias = 0.0
    weights = [0.0] * d

    for _ in range(epochs):
        grad_b = 0.0
        grad_w = [0.0] * d
        for row, label in zip(x_scaled, y):
            z = bias + sum(w * x for w, x in zip(weights, row))
            p = _sigmoid(z)
            err = p - label
            grad_b += err
            for j in range(d):
                grad_w[j] += err * row[j]

        bias -= lr * (grad_b / n)
        for j in range(d):
            weights[j] -= lr * ((grad_w[j] / n) + l2_alpha * weights[j])

    return bias, weights


def predict_proba(x_scaled: list[list[float]], bias: float, weights: list[float]) -> list[float]:
    return [_sigmoid(bias + sum(w * x for w, x in zip(weights, row))) for row in x_scaled]


def compute_roc_auc(y_true: list[int], y_score: list[float]) -> float:
    pairs = sorted(zip(y_score, y_true), key=lambda x: x[0])
    n_pos = sum(y_true)
    n_neg = len(y_true) - n_pos
    if n_pos == 0 or n_neg == 0:
        return 0.5
    rank_sum = 0.0
    for idx, (_, label) in enumerate(pairs, start=1):
        if label == 1:
            rank_sum += idx
    return (rank_sum - n_pos * (n_pos + 1) / 2.0) / (n_pos * n_neg)


def cross_validate(
    x_rows: list[list[float]], y_int: list[float], y_flare: list[int], folds: int = N_FOLDS
) -> dict:
    n = len(x_rows)
    indices = list(range(n))
    rng = random.Random(SEED + 1)
    rng.shuffle(indices)

    oof_int_pred = [0.0] * n
    oof_flare_prob = [0.0] * n

    fold_size = n // folds
    for f in range(folds):
        val_idx = set(indices[f * fold_size : (f + 1) * fold_size if f < folds - 1 else n])
        train_idx = [i for i in indices if i not in val_idx]
        val_list = sorted(val_idx)

        x_tr = [x_rows[i] for i in train_idx]
        y_tr_int = [y_int[i] for i in train_idx]
        y_tr_fl = [y_flare[i] for i in train_idx]
        x_va = [x_rows[i] for i in val_list]

        means, stds = fit_standard_scaler(x_tr)
        x_tr_s = transform_scaler(x_tr, means, stds)
        x_va_s = transform_scaler(x_va, means, stds)

        r_bias, r_w = fit_ridge_regression(x_tr_s, y_tr_int)
        c_bias, c_w = fit_logistic_regression(x_tr_s, y_tr_fl)

        va_int = predict_ridge(x_va_s, r_bias, r_w)
        va_prob = predict_proba(x_va_s, c_bias, c_w)

        for idx, p_i, p_f in zip(val_list, va_int, va_prob):
            oof_int_pred[idx] = p_i
            oof_flare_prob[idx] = p_f

    abs_errs = [abs(p - y) for p, y in zip(oof_int_pred, y_int)]
    sq_errs = [(p - y) ** 2 for p, y in zip(oof_int_pred, y_int)]
    y_mean = sum(y_int) / n
    ss_tot = sum((y - y_mean) ** 2 for y in y_int)
    r2 = 1.0 - (sum(sq_errs) / ss_tot)

    correct = sum(
        1 for prob, label in zip(oof_flare_prob, y_flare) if (prob >= 0.5) == (label == 1)
    )
    auc = compute_roc_auc(y_flare, oof_flare_prob)

    return {
        "cv_folds": folds,
        "training_samples": n,
        "flare_prevalence": round(sum(y_flare) / n, 4),
        "intensity_mae": round(sum(abs_errs) / n, 4),
        "intensity_rmse": round(math.sqrt(sum(sq_errs) / n), 4),
        "intensity_r2": round(r2, 4),
        "flare_accuracy": round(correct / n, 4),
        "flare_roc_auc": round(auc, 4),
    }


def main() -> None:
    x_rows, y_int, y_flare = generate_training_dataset()
    cv_metrics = cross_validate(x_rows, y_int, y_flare)

    means, stds = fit_standard_scaler(x_rows)
    x_scaled = transform_scaler(x_rows, means, stds)

    ridge_bias, ridge_weights = fit_ridge_regression(x_scaled, y_int)
    log_bias, log_weights = fit_logistic_regression(x_scaled, y_flare)

    artifact = {
        "model_name": "ChronoAI Dual-Head Health Forecaster",
        "version": "1.0.0",
        "algorithm": "StandardScaler + L2 Ridge Regressor + L2 Logistic Flare Classifier",
        "feature_names": FEATURE_NAMES,
        "feature_labels": FEATURE_LABELS,
        "scaler": {
            "means": [round(m, 6) for m in means],
            "stds": [round(s, 6) for s in stds],
        },
        "intensity_regressor": {
            "bias": round(ridge_bias, 6),
            "weights": [round(w, 6) for w in ridge_weights],
        },
        "flare_classifier": {
            "threshold_intensity": 6.8,
            "bias": round(log_bias, 6),
            "weights": [round(w, 6) for w in log_weights],
        },
        "cv_metrics": cv_metrics,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(artifact, indent=2)
    OUT_PATH.write_text(serialized + "\n", encoding="utf-8")
    OUT_JS_PATH.write_text(
        "// Auto-generated by ml/train_baseline_model.py\nconst pretrainedModel = "
        + serialized
        + ";\n\nexport default pretrainedModel;\n",
        encoding="utf-8",
    )
    print(f"Trained & exported baseline model to {OUT_PATH} and {OUT_JS_PATH}")
    print("5-Fold CV Metrics:", json.dumps(cv_metrics, indent=2))


if __name__ == "__main__":
    main()
