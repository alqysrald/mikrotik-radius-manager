from datetime import datetime
from typing import Optional
from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


# ==========================================
# FreeRADIUS Standard Tables
# ==========================================
class RadCheck(Base):
    __tablename__ = "radcheck"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    attribute: Mapped[str] = mapped_column(String(255), nullable=False)
    op: Mapped[str] = mapped_column(String(2), nullable=False, default=":=")
    value: Mapped[str] = mapped_column(String(255), nullable=False)


class RadReply(Base):
    __tablename__ = "radreply"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    attribute: Mapped[str] = mapped_column(String(255), nullable=False)
    op: Mapped[str] = mapped_column(String(2), nullable=False, default="=")
    value: Mapped[str] = mapped_column(String(255), nullable=False)


class RadGroupCheck(Base):
    __tablename__ = "radgroupcheck"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    groupname: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    attribute: Mapped[str] = mapped_column(String(255), nullable=False)
    op: Mapped[str] = mapped_column(String(2), nullable=False, default=":=")
    value: Mapped[str] = mapped_column(String(255), nullable=False)


class RadGroupReply(Base):
    __tablename__ = "radgroupreply"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    groupname: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    attribute: Mapped[str] = mapped_column(String(255), nullable=False)
    op: Mapped[str] = mapped_column(String(2), nullable=False, default="=")
    value: Mapped[str] = mapped_column(String(255), nullable=False)


class RadUserGroup(Base):
    __tablename__ = "radusergroup"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    groupname: Mapped[str] = mapped_column(String(255), nullable=False)
    priority: Mapped[int] = mapped_column(Integer, default=1)


class RadAcct(Base):
    __tablename__ = "radacct"

    radacctid: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    acctsessionid: Mapped[str] = mapped_column(String(64), nullable=False)
    acctuniqueid: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    username: Mapped[Optional[str]] = mapped_column(String(255), index=True)
    realm: Mapped[Optional[str]] = mapped_column(String(64))
    nasipaddress: Mapped[str] = mapped_column(String(45), nullable=False)
    nasportid: Mapped[Optional[str]] = mapped_column(String(32))
    nasporttype: Mapped[Optional[str]] = mapped_column(String(32))
    acctstarttime: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    acctupdatetime: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    acctstoptime: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    acctinterval: Mapped[Optional[int]] = mapped_column(BigInteger)
    acctsessiontime: Mapped[Optional[int]] = mapped_column(BigInteger)
    acctauthentic: Mapped[Optional[str]] = mapped_column(String(32))
    connectinfo_start: Mapped[Optional[str]] = mapped_column(String(128))
    connectinfo_stop: Mapped[Optional[str]] = mapped_column(String(128))
    acctinputoctets: Mapped[Optional[int]] = mapped_column(BigInteger, default=0)
    acctoutputoctets: Mapped[Optional[int]] = mapped_column(BigInteger, default=0)
    calledstationid: Mapped[Optional[str]] = mapped_column(String(50))
    callingstationid: Mapped[Optional[str]] = mapped_column(String(50))
    acctterminatecause: Mapped[Optional[str]] = mapped_column(String(32))
    servicetype: Mapped[Optional[str]] = mapped_column(String(32))
    framedprotocol: Mapped[Optional[str]] = mapped_column(String(32))
    framedipaddress: Mapped[Optional[str]] = mapped_column(String(45))


class RadPostAuth(Base):
    __tablename__ = "radpostauth"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(255), nullable=False)
    pass_: Mapped[Optional[str]] = mapped_column("pass", String(255))
    reply: Mapped[Optional[str]] = mapped_column(String(32))
    calledstationid: Mapped[Optional[str]] = mapped_column(String(50))
    callingstationid: Mapped[Optional[str]] = mapped_column(String(50))
    authdate: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Nas(Base):
    __tablename__ = "nas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nasname: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    shortname: Mapped[str] = mapped_column(String(32), nullable=False)
    type: Mapped[str] = mapped_column(String(30), default="mikrotik")
    ports: Mapped[Optional[int]] = mapped_column(Integer)
    secret: Mapped[str] = mapped_column(String(60), nullable=False)
    server: Mapped[Optional[str]] = mapped_column(String(64))
    community: Mapped[Optional[str]] = mapped_column(String(50))
    description: Mapped[Optional[str]] = mapped_column(String(200))


# ==========================================
# RADIUS Manager Business Tables
# ==========================================
class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(30), default="reseller")  # superadmin | reseller
    balance: Mapped[float] = mapped_column(Float, default=0.0)
    commission_rate: Mapped[float] = mapped_column(Float, default=0.0)  # Percentage discount/commission
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ResellerTransaction(Base):
    __tablename__ = "reseller_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reseller_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="CASCADE"), nullable=False)
    tx_type: Mapped[str] = mapped_column(String(30), nullable=False)  # deposit | debit | commission
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    balance_after: Mapped[float] = mapped_column(Float, nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    action_type: Mapped[str] = mapped_column(String(40), nullable=False)  # voucher | speed | kick | profile | router | backup
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="تم")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MikroTikRouter(Base):
    __tablename__ = "mikrotik_routers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    api_port: Mapped[int] = mapped_column(Integer, default=8728)
    api_username: Mapped[str] = mapped_column(String(100), default="admin")
    api_password: Mapped[str] = mapped_column(String(255), default="")
    api_ssl: Mapped[bool] = mapped_column(Boolean, default=False)
    radius_secret: Mapped[str] = mapped_column(String(100), default="testing123")
    coa_port: Mapped[int] = mapped_column(Integer, default=3799)
    routeros_version: Mapped[Optional[str]] = mapped_column(String(50))
    board_name: Mapped[Optional[str]] = mapped_column(String(100))
    architecture: Mapped[Optional[str]] = mapped_column(String(50))
    uptime: Mapped[Optional[str]] = mapped_column(String(100))
    service_mode: Mapped[str] = mapped_column(String(20), default="both")  # hotspot | pppoe | both
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_seen: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    service_type: Mapped[str] = mapped_column(String(20), default="both")  # hotspot | pppoe | both
    rate_limit: Mapped[str] = mapped_column(String(100), default="2M/10M")  # Rx/Tx e.g. 2M/10M
    session_timeout: Mapped[Optional[int]] = mapped_column(Integer)  # seconds
    idle_timeout: Mapped[Optional[int]] = mapped_column(Integer, default=300)  # seconds
    data_limit_mb: Mapped[Optional[int]] = mapped_column(BigInteger)  # Total MB
    validity_days: Mapped[Optional[int]] = mapped_column(Integer)  # Days after first login
    simultaneous_use: Mapped[int] = mapped_column(Integer, default=1)
    ip_pool: Mapped[Optional[str]] = mapped_column(String(100))  # For PPPoE Framed-Pool
    price: Mapped[float] = mapped_column(Float, default=0.0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    vouchers: Mapped[list["Voucher"]] = relationship(back_populates="profile")


class VoucherBatch(Base):
    __tablename__ = "voucher_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    reseller_id: Mapped[Optional[int]] = mapped_column(ForeignKey("admin_users.id"))
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    prefix: Mapped[str] = mapped_column(String(20), default="")
    code_length: Mapped[int] = mapped_column(Integer, default=8)
    code_type: Mapped[str] = mapped_column(String(20), default="digits")  # digits | alphanumeric
    service_type: Mapped[str] = mapped_column(String(20), default="hotspot")  # hotspot | pppoe
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    vouchers: Mapped[list["Voucher"]] = relationship(back_populates="batch", cascade="all, delete-orphan")


class Voucher(Base):
    __tablename__ = "vouchers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    password: Mapped[str] = mapped_column(String(100), nullable=False)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("voucher_batches.id", ondelete="CASCADE"))
    profile_id: Mapped[int] = mapped_column(ForeignKey("profiles.id"), nullable=False)
    reseller_id: Mapped[Optional[int]] = mapped_column(ForeignKey("admin_users.id"))
    service_type: Mapped[str] = mapped_column(String(20), default="hotspot")  # hotspot | pppoe
    status: Mapped[str] = mapped_column(String(20), default="unused")  # unused | active | expired | disabled
    mac_address: Mapped[Optional[str]] = mapped_column(String(32))
    bind_mac: Mapped[bool] = mapped_column(Boolean, default=True)
    first_used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    data_used_bytes: Mapped[int] = mapped_column(BigInteger, default=0)
    time_used_seconds: Mapped[int] = mapped_column(BigInteger, default=0)
    customer_name: Mapped[Optional[str]] = mapped_column(String(150))  # Useful for PPPoE subscribers
    customer_phone: Mapped[Optional[str]] = mapped_column(String(50))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    profile: Mapped["Profile"] = relationship(back_populates="vouchers")
    batch: Mapped[Optional["VoucherBatch"]] = relationship(back_populates="vouchers")
