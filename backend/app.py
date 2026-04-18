from __future__ import annotations

from typing import Literal, Optional

import numpy as np
import neuralfoil as nf
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Airfoil Drawer API", version="0.1.0")

# Local dev convenience. For production, tighten this.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PolarRequest(BaseModel):
    """
    Compute two polars with identical conditions:
    - baseline: typically NACA 0012 reference
    - edited: current spline-exported coordinates

    Coordinates must be in Selig order:
    TE upper -> LE -> TE lower.
    """

    baseline_points: list[tuple[float, float]] = Field(min_length=10)
    edited_points: list[tuple[float, float]] = Field(min_length=10)

    alpha_start: float = -5.0
    alpha_end: float = 15.0
    alpha_step: float = 0.5

    Re: float = 1e6
    n_crit: float = 9.0
    xtr_upper: float = 1.0
    xtr_lower: float = 1.0
    model_size: Literal["tiny", "small", "medium", "large", "xlarge"] = "large"


def _compute(points: list[tuple[float, float]], req: PolarRequest) -> dict[str, list[float]]:
    coords = np.array(points, dtype=float)
    alpha = np.arange(req.alpha_start, req.alpha_end + 1e-12, req.alpha_step, dtype=float)

    aero = nf.get_aero_from_coordinates(
        coordinates=coords,
        alpha=alpha,
        Re=req.Re,
        n_crit=req.n_crit,
        xtr_upper=req.xtr_upper,
        xtr_lower=req.xtr_lower,
        model_size=req.model_size,
    )

    # Normalize output to JSON-serializable lists.
    out: dict[str, list[float]] = {"alpha": alpha.tolist()}
    for key in ["analysis_confidence", "CL", "CD", "CM", "Top_Xtr", "Bot_Xtr"]:
        if key in aero:
            out[key] = np.array(aero[key], dtype=float).reshape(-1).tolist()
    return out


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/polars")
def polars(req: PolarRequest) -> dict[str, dict[str, list[float]]]:
    baseline = _compute(req.baseline_points, req)
    edited = _compute(req.edited_points, req)
    return {"baseline": baseline, "edited": edited}

