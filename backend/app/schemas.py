from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


# --- Auth ---
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str
    full_name: str


class AdminUserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    full_name: str
    password: str = Field(..., min_length=4)
    role: str = "reseller"
    balance: float = 0.0
    commission_rate: float = 0.0


class AdminUserOut(BaseModel):
    id: int
    username: str
    full_name: str
    role: str
    balance: float
    commission_rate: float
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ResellerTopupRequest(BaseModel):
    amount: float = Field(..., gt=0)
    description: str = "شحن رصيد"


class ResellerTransactionOut(BaseModel):
    id: int
    reseller_id: int
    tx_type: str
    amount: float
    balance_after: float
    description: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TelegramSettingsSchema(BaseModel):
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    notify_router_down: bool = True
    notify_pppoe_expiring: bool = True
    notify_daily_sales: bool = True
    hotspot_login_url: str = "http://hotspot.local/login"


# --- Routers (NAS) ---
class RouterCreate(BaseModel):
    name: str
    ip_address: str
    api_port: int = 8728
    api_username: str = "admin"
    api_password: str = ""
    api_ssl: bool = False
    radius_secret: str = "testing123"
    coa_port: int = 3799
    service_mode: str = "both"


class RouterUpdate(BaseModel):
    name: Optional[str] = None
    api_port: Optional[int] = None
    api_username: Optional[str] = None
    api_password: Optional[str] = None
    api_ssl: Optional[bool] = None
    radius_secret: Optional[str] = None
    coa_port: Optional[int] = None
    service_mode: Optional[str] = None
    is_active: Optional[bool] = None


class RouterOut(BaseModel):
    id: int
    name: str
    ip_address: str
    api_port: int
    api_username: str
    api_ssl: bool
    radius_secret: str
    coa_port: int
    routeros_version: Optional[str]
    board_name: Optional[str] = None
    architecture: Optional[str] = None
    uptime: Optional[str] = None
    service_mode: str
    is_active: bool
    last_seen: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Profiles ---
class ProfileCreate(BaseModel):
    name: str
    service_type: str = "both"  # hotspot | pppoe | both
    rate_limit: str = "2M/10M"
    session_timeout: Optional[int] = None  # seconds
    idle_timeout: Optional[int] = 300
    data_limit_mb: Optional[int] = None
    validity_days: Optional[int] = None
    simultaneous_use: int = 1
    ip_pool: Optional[str] = None
    price: float = 0.0


class ProfileOut(ProfileCreate):
    id: int
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Vouchers & PPPoE Users ---
class BatchGenerateRequest(BaseModel):
    batch_name: str
    profile_id: int
    quantity: int = Field(..., ge=1, le=5000)
    prefix: str = ""
    code_length: int = Field(8, ge=4, le=16)
    code_type: str = "digits"  # digits | alphanumeric
    same_password: bool = True  # For Hotspot PIN-only cards
    service_type: str = "hotspot"  # hotspot | pppoe
    bind_mac: bool = True


class SingleUserCreate(BaseModel):
    username: str
    password: str
    profile_id: int
    service_type: str = "pppoe"
    bind_mac: bool = False
    mac_address: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    notes: Optional[str] = None


class VoucherOut(BaseModel):
    id: int
    username: str
    password: str
    batch_id: Optional[int]
    profile_id: int
    service_type: str
    status: str
    mac_address: Optional[str]
    bind_mac: bool
    first_used_at: Optional[datetime]
    expires_at: Optional[datetime]
    data_used_bytes: int
    time_used_seconds: int
    customer_name: Optional[str]
    customer_phone: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class BatchOut(BaseModel):
    id: int
    name: str
    profile_id: int
    quantity: int
    prefix: str
    code_length: int
    code_type: str
    service_type: str
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Active Sessions ---
class ActiveSessionOut(BaseModel):
    radacctid: int
    acctsessionid: str
    username: Optional[str]
    nasipaddress: str
    framedipaddress: Optional[str]
    callingstationid: Optional[str]
    servicetype: Optional[str]
    framedprotocol: Optional[str]
    acctstarttime: Optional[datetime]
    acctsessiontime: Optional[int]
    acctinputoctets: Optional[int]
    acctoutputoctets: Optional[int]


class DisconnectRequest(BaseModel):
    username: str
    nas_ip: str
    acct_session_id: Optional[str] = None
    service_type: str = "hotspot"


class CoASpeedRequest(BaseModel):
    username: str
    nas_ip: str
    rate_limit: str
    acct_session_id: Optional[str] = None
