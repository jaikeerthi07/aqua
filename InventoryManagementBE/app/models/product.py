from app import db
from datetime import datetime

class Product(db.Model):
    __tablename__ = "products"

    id = db.Column(db.Integer, primary_key=True)

    # Description of Goods (stored in name for compatibility across modules)
    name = db.Column(db.String(200), nullable=False)
    model = db.Column(db.String(100), default="")
    type = db.Column(db.String(100), default="")
    watts = db.Column(db.Float)

    buy_price = db.Column(db.Float, nullable=False, default=0.0)
    # Rate per unit (stored in sell_price for compatibility)
    sell_price = db.Column(db.Float, nullable=False, default=0.0)
    # Qty (stored in quantity)
    quantity = db.Column(db.Integer, nullable=False, default=0)

    # Estimate Bill / Product fields
    per = db.Column(db.String(50), default="Nos")
    total = db.Column(db.Float, default=0.0)
    disc_percent = db.Column(db.Float, default=0.0)
    disc_amt = db.Column(db.Float, default=0.0)

    profit_percent = db.Column(db.Float, default=0.0)
    amount = db.Column(db.Float, default=0.0)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def calculate_values(self, prefer_disc_amt=False):
        qty = float(self.quantity or 0)
        rate = float(self.sell_price or 0)
        self.total = round(qty * rate, 2)

        disc_pct = float(self.disc_percent or 0)
        disc_amount = float(self.disc_amt or 0)

        if prefer_disc_amt:
            self.disc_amt = round(min(max(0.0, disc_amount), self.total), 2)
            self.disc_percent = round((self.disc_amt / self.total) * 100, 2) if self.total > 0 else 0.0
        elif disc_pct > 0:
            self.disc_amt = round((self.total * disc_pct) / 100.0, 2)
        else:
            self.disc_amt = round(min(max(0.0, disc_amount), self.total), 2)

        self.amount = round(max(0.0, self.total - self.disc_amt), 2)

        if self.buy_price and self.buy_price > 0:
            self.profit_percent = round(
                ((rate - self.buy_price) / self.buy_price) * 100, 2
            )
        else:
            self.profit_percent = 0.0

    def to_dict(self):
        rate = float(self.sell_price or 0)
        qty = int(self.quantity or 0)
        computed_total = round(rate * qty, 2)
        total = float(self.total) if (self.total is not None and (self.total > 0 or computed_total == 0)) else computed_total
        disc_percent = float(self.disc_percent or 0)
        disc_amt = float(self.disc_amt or 0)
        amount = round(max(0.0, total - disc_amt), 2)
        return {
            "id": self.id,
            "description": self.name,
            "name": self.name,
            "model": self.model or "",
            "type": self.type or "",
            "watts": self.watts,
            "buyPrice": float(self.buy_price or 0),
            "rate": rate,
            "sellPrice": rate,
            "qty": qty,
            "quantity": qty,
            "per": self.per or "Nos",
            "total": round(total, 2),
            "discPercent": round(disc_percent, 2),
            "discAmt": round(disc_amt, 2),
            "profitPercent": float(self.profit_percent or 0),
            "amount": round(amount, 2),
            "created_at": self.created_at.isoformat() if self.created_at else None
        }