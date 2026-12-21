import sys

if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config import Config

# Initialize extensions
db = SQLAlchemy()
migrate = Migrate()
jwt = JWTManager()


def create_app():
    app = Flask(__name__)
    print("Creating Flask App...")
    app.config.from_object(Config)

    # Initialize database
    db.init_app(app)
    migrate.init_app(app, db)
    
    # Initialize JWT
    jwt.init_app(app)

    # Enable CORS
    CORS(
        app,
        supports_credentials=True,
        origins=["http://localhost:3000", "http://127.0.0.1:3000", r"https://.*\.vercel\.app"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
        allow_headers=["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"],
        expose_headers=["Content-Type", "Authorization", "Content-Disposition"],
    )

    # Import models so Flask-Migrate detects them
    from app import models

    # Ensure tables and demo seed exist when running with SQLite (Vercel)
    with app.app_context():
        try:
            db_uri = app.config.get('SQLALCHEMY_DATABASE_URI', '')
            if db_uri.startswith('sqlite:'):
                import os
                os.makedirs(app.config.get('UPLOAD_FOLDER', '/tmp/uploads'), exist_ok=True)
                db.create_all()
                from app.models.login import login as LoginModel
                from app.models.usertype import UserType
                if not UserType.query.filter_by(name='Admin').first():
                    db.session.add(UserType(name='Admin', permissions='{}'))
                    db.session.commit()
                if not LoginModel.query.first():
                    db.session.add(LoginModel(
                        email='admin@luckyaquarium.com',
                        username='Admin',
                        password='password123'
                    ))
                    db.session.commit()
                    print("[+] Seeded default SQLite demo admin user")
        except Exception as e:
            print(f"SQLite init/seed info: {e}")

    # Auto-add new break columns to attendance table if missing
    with app.app_context():
        try:
            from sqlalchemy import inspect, text
            inspector = inspect(db.engine)
            if 'attendance' in inspector.get_table_names():
                columns = [c['name'] for c in inspector.get_columns('attendance')]
                new_cols = [
                    ('break_1_start', 'DATETIME'),
                    ('break_1_end', 'DATETIME'),
                    ('break_2_start', 'DATETIME'),
                    ('break_2_end', 'DATETIME'),
                    ('total_break_time', 'FLOAT'),
                    ('excess_break_time', 'FLOAT')
                ]
                with db.engine.begin() as conn:
                    for col_name, col_type in new_cols:
                        if col_name not in columns:
                            conn.execute(text(f"ALTER TABLE attendance ADD COLUMN {col_name} {col_type}"))
                            print(f"[+] Added column {col_name} to attendance table")
            if 'bills' in inspector.get_table_names():
                bill_columns = [c['name'] for c in inspector.get_columns('bills')]
                if 'attachment' not in bill_columns:
                    with db.engine.begin() as conn:
                        conn.execute(text("ALTER TABLE bills ADD COLUMN attachment VARCHAR(500)"))
                        print("[+] Added column attachment to bills table")
            if 'service_bill_items' in inspector.get_table_names():
                sb_columns = [c['name'] for c in inspector.get_columns('service_bill_items')]
                sb_new_cols = [
                    ('entry_type', "VARCHAR(20) DEFAULT 'service'"),
                    ('product_model', 'VARCHAR(100)'),
                    ('product_type', 'VARCHAR(100)'),
                    ('warranty', 'VARCHAR(100)'),
                    ('buy_price', 'FLOAT DEFAULT 0'),
                ]
                with db.engine.begin() as conn:
                    for col_name, col_type in sb_new_cols:
                        if col_name not in sb_columns:
                            conn.execute(text(f"ALTER TABLE service_bill_items ADD COLUMN {col_name} {col_type}"))
                            print(f"[+] Added column {col_name} to service_bill_items table")
            if 'customers' not in inspector.get_table_names():
                from app.models.customer import Customer
                Customer.__table__.create(db.engine, checkfirst=True)
                print("[+] Created customers table")
            if 'supplier_invoices' not in inspector.get_table_names():
                from app.models.supplier_invoice import SupplierInvoice, SupplierInvoiceItem
                SupplierInvoice.__table__.create(db.engine, checkfirst=True)
                SupplierInvoiceItem.__table__.create(db.engine, checkfirst=True)
                print("[+] Created supplier_invoices and supplier_invoice_items tables")

            table_migrations = {
                'products': [
                    ('per', "VARCHAR(50) DEFAULT 'Nos'"),
                    ('total', 'FLOAT DEFAULT 0'),
                    ('disc_percent', 'FLOAT DEFAULT 0'),
                    ('disc_amt', 'FLOAT DEFAULT 0'),
                ],
                'bill_items': [
                    ('disc_percent', 'FLOAT DEFAULT 0'),
                    ('disc_amt', 'FLOAT DEFAULT 0'),
                ],
            }
            for tbl_name, cols_to_add in table_migrations.items():
                if tbl_name in inspector.get_table_names():
                    existing_cols = [c['name'] for c in inspector.get_columns(tbl_name)]
                    with db.engine.begin() as conn:
                        for col_name, col_type in cols_to_add:
                            if col_name not in existing_cols:
                                conn.execute(text(f"ALTER TABLE {tbl_name} ADD COLUMN {col_name} {col_type}"))
                                print(f"[+] Added column {col_name} to {tbl_name} table")
        except Exception as e:
            print(f"Migration check info: {e}")

    # Register Blueprints
    from app.routes.login_routes import login_bp
    from app.routes.product_routes import product_bp
    from app.routes.billing_routes import billing_bp
    from app.routes.supplier_routes import supplier_bp
    from app.routes.supplier_invoice_routes import supplier_invoice_bp
    from app.routes.quotation_routes import quotation_bp
    from app.routes.invoice_routes import invoice_bp
    from app.routes.service_routes import service_bp
    from app.routes.usertype_routes import user_type_bp
    from app.routes.employee_routes import employee_bp
    from app.routes.attendance_routes import attendance_bp
    from app.routes.current_company_routes import company_bp
    from app.routes.enquiry_routes import enquiry_bp
    from app.routes.discount_routes import discount_bp
    from app.routes.permissions_routes import permissions_bp
    from app.routes.payment_routes import payment_tracking_bp
    from app.routes.Check_permissions_routes import check_permissions_bp
    from app.routes.restore_permissions_routes import restore_permissions_bp
    from app.routes.salary_routes import salary_bp

    app.register_blueprint(login_bp, url_prefix="/api")
    app.register_blueprint(product_bp, url_prefix="/api")
    app.register_blueprint(billing_bp, url_prefix="/api")
    app.register_blueprint(supplier_bp)
    app.register_blueprint(supplier_invoice_bp, url_prefix="/api")
    app.register_blueprint(quotation_bp, url_prefix='/api')
    app.register_blueprint(invoice_bp, url_prefix='/api')
    app.register_blueprint(service_bp)
    app.register_blueprint(user_type_bp)
    app.register_blueprint(employee_bp, url_prefix="/api")
    app.register_blueprint(attendance_bp, url_prefix="/api/attendance")
    app.register_blueprint(salary_bp, url_prefix="/api/salary")
    app.register_blueprint(company_bp)
    app.register_blueprint(enquiry_bp, url_prefix="/api") 
    app.register_blueprint(discount_bp)
    app.register_blueprint(permissions_bp)
    app.register_blueprint(payment_tracking_bp)
    app.register_blueprint(check_permissions_bp)
    app.register_blueprint(restore_permissions_bp)

    # Public short URL for customer bill PDF download
    from app.routes.billing_routes import download_bill_pdf

    @app.route('/bill/<path:filename>', methods=['GET'])
    def public_bill_pdf(filename):
        return download_bill_pdf(filename)

    # Health Check Route
    @app.route('/api/health', methods=['GET'])
    def health_check():
        return {
            "status": "healthy",
            "message": "API is working"
        }, 200

    return app