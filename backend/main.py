import os
from datetime import date
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv(override=True)

app = FastAPI(title="Aviation Flee/Users/mindylexi/Library/Application Support/Google/DriveFS/Resources/ic_close_grey600_24dp.svgt Fuel Analytics API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "*"],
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
    origin_icao: str = Field(..., min_length=4, max_length=4)
    dest_icao: str = Field(..., min_length=4, max_length=4)
    block_time_mins: int = Field(..., gt=0)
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

@app.get("/")
def health_check():
    return {"status": "online", "service": "Aviation Fuel Analytics API"}

@app.get("/api/analytics")
def get_fuel_analytics():
    try:
        res = supabase.table("fuel_analytics_summary").select("*").order("flight_date", desc=True).execute()
        return {"status": "success", "data": res.data}
    except Exception as e:
        print("SUPABASE ERROR:", repr(e))
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/metadata")
def get_fleet_and_airports():
    try:
        fleet = supabase.table("aircraft_fleet").select("*").execute()
        airports = supabase.table("airports").select("*").execute()
        return {"fleet": fleet.data, "airports": airports.data}
    except Exception as e:
        print("SUPABASE ERROR:", repr(e))
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/flights")
def create_flight_log(flight: FlightLogInput):
    try:
        data = flight.model_dump(mode="json")

        # 1. เพิ่มทะเบียนเครื่องบินใหม่อัตโนมัติถ้ายังไม่มีในระบบ
        existing_ac = supabase.table("aircraft_fleet").select("tail_number").eq("tail_number", data["tail_number"]).execute()
        if not existing_ac.data:
            supabase.table("aircraft_fleet").insert({
                "tail_number": data["tail_number"],
                "aircraft_type": "Custom / Unassigned",
                "engine_type": "Standard Jet",
                "max_fuel_cap_kg": 25000,
                "standard_burn_rate": 2400
            }).execute()

        # 2. เพิ่มรหัสสนามบินใหม่อัตโนมัติถ้ายังไม่มีในระบบ
        for code in [data["origin_icao"], data["dest_icao"]]:
            existing_ap = supabase.table("airports").select("icao_code").eq("icao_code", code).execute()
            if not existing_ap.data:
                supabase.table("airports").insert({
                    "icao_code": code,
                    "iata_code": code[1:],
                    "airport_name": f"Airport ({code})",
                    "timezone": "UTC"
                }).execute()

        # 3. บันทึกข้อมูลเที่ยวบิน
        res = supabase.table("flight_logs").insert(data).execute()
        return {"status": "created", "data": res.data}
    except Exception as e:
        print("SUPABASE ERROR:", repr(e))
        raise HTTPException(status_code=400, detail=str(e))
