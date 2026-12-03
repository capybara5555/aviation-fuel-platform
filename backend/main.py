import os
from datetime import date
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv(override=True)

app = FastAPI(title="Aviation Fleet Fuel Analytics API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PROJECT_REF = "pcitofemjkhxvxuqdzby"
SUPABASE_URL = f"https://{PROJECT_REF}.supabase.co"
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)


class FlightLogInput(BaseModel):
    flight_number: str = Field(..., min_length=3, max_length=10)
    flight_date: date
    tail_number: str
    origin_icao: str = Field(..., min_length=3, max_length=4)
    dest_icao: str = Field(..., min_length=3, max_length=4)
    block_time_mins: int = Field(..., gt=0)
    distance_nm: float = Field(default=400, ge=0)
    payload_kg: float = Field(..., ge=0)
    planned_fuel_kg: float = Field(..., gt=0)
    actual_fuel_kg: float = Field(..., gt=0)
    fuel_price_per_kg: float = Field(..., gt=0)
    uploaded_by: str

    @model_validator(mode="after")
    def validate_flight_rules(self):
        if self.origin_icao.upper() == self.dest_icao.upper():
            raise ValueError("สนามบินต้นทางและปลายทางต้องไม่ซ้ำกัน")
        self.origin_icao = self.origin_icao.upper()
        self.dest_icao = self.dest_icao.upper()
        self.tail_number = self.tail_number.upper()
        self.flight_number = self.flight_number.upper()
        return self


def ensure_master_data(data: dict):
    existing_ac = (
        supabase.table("aircraft_fleet")
        .select("tail_number")
        .eq("tail_number", data["tail_number"])
        .execute()
    )
    if not existing_ac.data:
        supabase.table("aircraft_fleet").insert(
            {
                "tail_number": data["tail_number"],
                "aircraft_type": "Custom / Fleet",
                "engine_type": "Standard Jet",
                "max_fuel_cap_kg": 25000,
                "standard_burn_rate": 2400,
            }
        ).execute()

    for code in [data["origin_icao"], data["dest_icao"]]:
        existing_ap = (
            supabase.table("airports")
            .select("icao_code")
            .eq("icao_code", code)
            .execute()
        )
        if not existing_ap.data:
            supabase.table("airports").insert(
                {
                    "icao_code": code,
                    "iata_code": code[1:],
                    "airport_name": f"Airport ({code})",
                    "timezone": "UTC",
                }
            ).execute()


@app.get("/")
def health_check():
    return {"status": "online", "version": "2.0.0"}


@app.get("/api/analytics")
def get_fuel_analytics():
    try:
        res = (
            supabase.table("fuel_analytics_summary")
            .select("*")
            .order("flight_date", desc=True)
            .execute()
        )
        raw = supabase.table("flight_logs").select("*").execute()
        raw_map = {item["flight_id"]: item for item in raw.data}
        for row in res.data:
            r = raw_map.get(row["flight_id"], {})
            row["block_time_mins"] = r.get("block_time_mins", 60)
            row["distance_nm"] = r.get("distance_nm", 400)
            row["payload_kg"] = r.get("payload_kg", 0)
            row["planned_fuel_kg"] = r.get("planned_fuel_kg", 0)
            row["actual_fuel_kg"] = r.get("actual_fuel_kg", 0)
            row["fuel_price_per_kg"] = r.get("fuel_price_per_kg", 28.5)
        return {"status": "success", "data": res.data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/flights")
def create_flight_log(flight: FlightLogInput):
    try:
        data = flight.model_dump(mode="json")
        ensure_master_data(data)
        res = supabase.table("flight_logs").insert(data).execute()
        return {"status": "created", "data": res.data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.put("/api/flights/{flight_id}")
def update_flight_log(flight_id: str, flight: FlightLogInput):
    try:
        data = flight.model_dump(mode="json")
        ensure_master_data(data)
        res = (
            supabase.table("flight_logs")
            .update(data)
            .eq("flight_id", flight_id)
            .execute()
        )
        return {"status": "updated", "data": res.data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/flights/{flight_id}")
def delete_flight_log(flight_id: str):
    try:
        res = (
            supabase.table("flight_logs")
            .delete()
            .eq("flight_id", flight_id)
            .execute()
        )
        return {"status": "deleted", "data": res.data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
