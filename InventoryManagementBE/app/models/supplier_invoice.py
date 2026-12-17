from app import db
from datetime import datetime


class SupplierInvoice(db.Model):
    __tablename__ = 'supplier_invoices'

    id = db.Column(db.Integer, primary_key=True)
    invoice_number = db.Column(db.String(50), unique=True, nullable=False)

    # Supplier details (Bill Issuer - top-left)
    supplier_id = db.Column(db.Integer, nullable=True)
    supplier_name = db.Column(db.String(150), nullable=False)
    supplier_company = db.Column(db.String(150), default='')
    supplier_address = db.Column(db.Text, default='')
    supplier_phone = db.Column(db.String(30), default='')

    # Store / Buyer details (top-right, editable)
    store_name = db.Column(db.String(150), default='')
    store_address = db.Column(db.Text, default='')
    store_phone = db.Column(db.String(30), default='')

    # Bill metadata
    invoice_date = db.Column(db.Date, nullable=False, default=datetime.utcnow)
    bill_type = db.Column(db.String(30), default='CREDIT')

    # Financial details
    subtotal = db.Column(db.Float, default=0.0)
    p_disc = db.Column(db.Float, default=0.0)
    net_amount = db.Column(db.Float, default=0.0)
    cr_dr_note = db.Column(db.Float, default=0.0)
    old_balance = db.Column(db.Float, default=0.0)
    estimate_amt = db.Column(db.Float, default=0.0)
    received_amt = db.Column(db.Float, default=0.0)
    total_balance = db.Column(db.Float, default=0.0)

    # Payment details
    payment_method = db.Column(db.String(30), default='credit')
    payment_status = db.Column(db.String(20), default='unpaid')
    payment_date = db.Column(db.DateTime, nullable=True)

    # Notes & Status
    notes = db.Column(db.Text, default='** Goods once sold cannot be taken back or exchanged **')
    status = db.Column(db.String(20), default='pending')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    items = db.relationship(
        'SupplierInvoiceItem',
        backref='supplier_invoice',
        lazy=True,
        cascade='all, delete-orphan'
    )

    def calculate_totals(self, manual_total_balance=None):
        """Calculate P.Disc, Net Amount, Estimate Amt, and Total Balance."""
        if not self.items:
            self.items = []

        self.subtotal = round(sum(float(item.total or 0) for item in self.items), 2)
        self.p_disc = round(sum(float(item.disc_amt or 0) for item in self.items), 2)
        self.net_amount = round(sum(float(item.amount or 0) for item in self.items), 2)
        self.estimate_amt = self.net_amount

        old_bal = float(self.old_balance or 0)
        rec_amt = float(self.received_amt or 0)
        if manual_total_balance is not None:
            self.total_balance = round(float(manual_total_balance), 2)
        else:
            self.total_balance = round(old_bal + self.estimate_amt - rec_amt, 2)

    def to_dict(self):
        return {
            'id': self.id,
            'invoice_number': self.invoice_number,
            'invoiceNumber': self.invoice_number,
            'supplier_id': self.supplier_id,
            'supplierId': self.supplier_id,
            'supplier_name': self.supplier_name,
            'supplierName': self.supplier_name,
            'supplier_company': self.supplier_company or '',
            'supplierCompany': self.supplier_company or '',
            'supplier_address': self.supplier_address or '',
            'supplierAddress': self.supplier_address or '',
            'supplier_phone': self.supplier_phone or '',
            'supplierPhone': self.supplier_phone or '',
            'store_name': self.store_name or '',
            'storeName': self.store_name or '',
            'store_address': self.store_address or '',
            'storeAddress': self.store_address or '',
            'store_phone': self.store_phone or '',
            'storePhone': self.store_phone or '',
            'invoice_date': self.invoice_date.isoformat() if self.invoice_date else None,
            'invoiceDate': self.invoice_date.isoformat() if self.invoice_date else None,
            'bill_type': self.bill_type or 'CREDIT',
            'billType': self.bill_type or 'CREDIT',
            'subtotal': round(float(self.subtotal or 0), 2),
            'p_disc': round(float(self.p_disc or 0), 2),
            'pDisc': round(float(self.p_disc or 0), 2),
            'net_amount': round(float(self.net_amount or 0), 2),
            'netAmount': round(float(self.net_amount or 0), 2),
            'cr_dr_note': round(float(self.cr_dr_note or 0), 2),
            'crDrNote': round(float(self.cr_dr_note or 0), 2),
            'old_balance': round(float(self.old_balance or 0), 2),
            'oldBalance': round(float(self.old_balance or 0), 2),
            'estimate_amt': round(float(self.estimate_amt or 0), 2),
            'estimateAmt': round(float(self.estimate_amt or 0), 2),
            'received_amt': round(float(self.received_amt or 0), 2),
            'receivedAmt': round(float(self.received_amt or 0), 2),
            'total_balance': round(float(self.total_balance or 0), 2),
            'totalBalance': round(float(self.total_balance or 0), 2),
            'total': round(float(self.net_amount or 0), 2),
            'payment_method': self.payment_method or 'credit',
            'paymentMethod': self.payment_method or 'credit',
            'payment_status': self.payment_status or 'unpaid',
            'paymentStatus': self.payment_status or 'unpaid',
            'payment_date': self.payment_date.isoformat() if self.payment_date else None,
            'paymentDate': self.payment_date.isoformat() if self.payment_date else None,
            'notes': self.notes or '',
            'status': self.status or 'pending',
            'items': [item.to_dict() for item in sorted(self.items, key=lambda x: (x.sno or x.id or 0))],
            'created_at': (self.created_at.isoformat() + 'Z') if self.created_at else None,
            'createdAt': (self.created_at.isoformat() + 'Z') if self.created_at else None,
            'updated_at': (self.updated_at.isoformat() + 'Z') if self.updated_at else None,
            'updatedAt': (self.updated_at.isoformat() + 'Z') if self.updated_at else None,
        }


class SupplierInvoiceItem(db.Model):
    __tablename__ = 'supplier_invoice_items'

    id = db.Column(db.Integer, primary_key=True)
    supplier_invoice_id = db.Column(db.Integer, db.ForeignKey('supplier_invoices.id'), nullable=False)
    product_id = db.Column(db.Integer, nullable=True)

    sno = db.Column(db.Integer, default=1)
    description = db.Column(db.String(200), nullable=False)
    product_type = db.Column(db.String(100), default='')
    qty = db.Column(db.Integer, nullable=False, default=1)
    rate = db.Column(db.Float, nullable=False, default=0.0)
    per = db.Column(db.String(50), default='Nos')
    total = db.Column(db.Float, nullable=False, default=0.0)
    disc_percent = db.Column(db.Float, default=0.0)
    disc_amt = db.Column(db.Float, default=0.0)
    amount = db.Column(db.Float, nullable=False, default=0.0)

    def calculate_totals(self, prefer_disc_amt=False):
        qty_val = float(self.qty or 0)
        rate_val = float(self.rate or 0)
        line_total = round(qty_val * rate_val, 2)
        self.total = line_total

        disc_pct = float(self.disc_percent or 0)
        disc_amount = float(self.disc_amt or 0)

        if prefer_disc_amt:
            self.disc_amt = round(min(max(0.0, disc_amount), line_total), 2)
            self.disc_percent = round((self.disc_amt / line_total) * 100, 2) if line_total > 0 else 0.0
        elif disc_pct > 0:
            self.disc_amt = round((line_total * disc_pct) / 100.0, 2)
        else:
            self.disc_amt = round(min(max(0.0, disc_amount), line_total), 2)

        self.amount = round(max(0.0, line_total - self.disc_amt), 2)

    def to_dict(self):
        return {
            'id': self.id,
            'sno': int(self.sno or 1),
            'product_id': self.product_id or 0,
            'productId': self.product_id or 0,
            'description': self.description,
            'type': self.product_type or '',
            'product_type': self.product_type or '',
            'productType': self.product_type or '',
            'qty': int(self.qty or 0),
            'quantity': int(self.qty or 0),
            'rate': round(float(self.rate or 0), 2),
            'per': self.per or 'Nos',
            'total': round(float(self.total or 0), 2),
            'disc_percent': round(float(self.disc_percent or 0), 2),
            'discPercent': round(float(self.disc_percent or 0), 2),
            'disc_amt': round(float(self.disc_amt or 0), 2),
            'discAmt': round(float(self.disc_amt or 0), 2),
            'amount': round(float(self.amount or 0), 2),
        }
