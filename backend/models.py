from sqlalchemy import Column, Integer, String, Date, Float, Index, BigInteger, Numeric
from database import Base

class StockData(Base):
    __tablename__ = 'stock_data'

    id = Column(Integer, primary_key=True, index=True)
    ticker = Column(String(20), nullable=False)
    date = Column(Date, nullable=False)
    open = Column(Float, nullable=False)
    high = Column(Float, nullable=False)
    low = Column(Float, nullable=False)
    close = Column(Float, nullable=False)
    volume = Column(BigInteger, nullable=False)

    __table_args__ = (
        Index('ix_stock_data_ticker_date', 'ticker', 'date'),
    )

class FundamentalData(Base):
    __tablename__ = 'fundamental_data'

    id = Column(Integer, primary_key=True, index=True)
    ticker = Column(String(20), nullable=False)
    date = Column(Date, nullable=False)
    market_cap = Column(Numeric(precision=20, scale=2), nullable=True)
    roe = Column(Float, nullable=True)
    roce = Column(Float, nullable=True)
    pat = Column(Numeric(precision=20, scale=2), nullable=True)
    pe_ratio = Column(Float, nullable=True)

    __table_args__ = (
        Index('ix_fundamental_data_ticker_date', 'ticker', 'date'),
    )
