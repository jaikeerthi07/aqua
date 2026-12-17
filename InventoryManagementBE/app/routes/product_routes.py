import re
from flask import Blueprint, request, jsonify
from app.models.product import Product
from app import db

product_bp = Blueprint("product_bp", __name__)


def _parse_watts(raw_watts):
    """Parse warranty/watts value safely for the Float column; return None when empty/non-numeric."""
    if raw_watts is None:
        return None
    text = str(raw_watts).strip()
    if not text:
        return None
    try:
        return float(text)
    except (TypeError, ValueError):
        match = re.search(r'-?\d+(?:\.\d+)?', text)
        return float(match.group(0)) if match else None


def _get_description(data):
    return (data.get("description") if data.get("description") is not None else data.get("name", "")).strip()


def _get_rate(data, default=0.0):
    val = data.get("rate")
    if val is None or val == "":
        val = data.get("sellPrice")
    if val is None or val == "":
        return default
    return float(val)


def _get_qty(data, default=0):
    val = data.get("qty")
    if val is None or val == "":
        val = data.get("quantity")
    if val is None or val == "":
        return default
    return int(val)


def _get_float(data, *keys, default=0.0):
    for k in keys:
        if k in data and data[k] is not None and data[k] != "":
            return float(data[k])
    return default


# Validation function
def validate_product_data(data, is_update=False):
    errors = []

    if not is_update or ("description" in data or "name" in data):
        if not _get_description(data):
            errors.append("Description of Goods is required")

    if "buyPrice" in data and data.get("buyPrice") not in (None, ""):
        try:
            if float(data.get("buyPrice")) < 0:
                errors.append("Buy price cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid buy price")

    if not is_update or ("rate" in data or "sellPrice" in data):
        try:
            if _get_rate(data, 0.0) < 0:
                errors.append("Rate cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid rate")

    if not is_update or ("qty" in data or "quantity" in data):
        try:
            if _get_qty(data, 0) < 0:
                errors.append("Qty cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid qty")

    if "discPercent" in data or "disc_percent" in data:
        try:
            dp = _get_float(data, "discPercent", "disc_percent", default=0.0)
            if dp < 0 or dp > 100:
                errors.append("Disc% must be between 0 and 100")
        except (TypeError, ValueError):
            errors.append("Invalid Disc%")

    if "discAmt" in data or "disc_amt" in data:
        try:
            if _get_float(data, "discAmt", "disc_amt", default=0.0) < 0:
                errors.append("DiscAmt cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid DiscAmt")

    return errors


# ------------------ CREATE PRODUCT ------------------
@product_bp.route("/products", methods=["POST"])
def create_product():
    try:
        data = request.get_json() or {}

        errors = validate_product_data(data)
        if errors:
            return jsonify({"errors": errors}), 400

        watts = _parse_watts(data.get("watts"))
        disc_percent = _get_float(data, "discPercent", "disc_percent", default=0.0)
        disc_amt = _get_float(data, "discAmt", "disc_amt", default=0.0)
        prefer_disc_amt = ("discAmt" in data or "disc_amt" in data) and disc_percent == 0 and disc_amt > 0

        product = Product(
            name=_get_description(data),
            model=(data.get("model") or "").strip(),
            type=(data.get("type") or "").strip(),
            watts=watts,
            buy_price=_get_float(data, "buyPrice", "buy_price", default=0.0),
            sell_price=_get_rate(data, 0.0),
            quantity=_get_qty(data, 0),
            per=((data.get("per") or "Nos").strip() or "Nos"),
            disc_percent=disc_percent,
            disc_amt=disc_amt,
        )

        product.calculate_values(prefer_disc_amt=prefer_disc_amt)

        db.session.add(product)
        db.session.commit()

        return jsonify(product.to_dict()), 201

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ PRODUCT STATISTICS ------------------
# Must be defined BEFORE /products/<int:id> to avoid route conflict
@product_bp.route("/products/statistics", methods=["GET"])
def get_product_statistics():
    try:
        from sqlalchemy import func
        
        stats = db.session.query(
            func.count(Product.id).label('total_products'),
            func.sum(Product.quantity).label('total_quantity'),
            func.avg(Product.sell_price).label('avg_sell_price'),
            func.avg(Product.buy_price).label('avg_buy_price'),
            func.sum(Product.amount).label('total_value')
        ).first()
        
        # Get counts by type
        type_counts = db.session.query(
            Product.type,
            func.count(Product.id).label('count')
        ).group_by(Product.type).all()
        
        return jsonify({
            'total_products': stats.total_products or 0,
            'total_quantity': stats.total_quantity or 0,
            'average_sell_price': round(stats.avg_sell_price or 0, 2),
            'average_buy_price': round(stats.avg_buy_price or 0, 2),
            'total_inventory_value': round(stats.total_value or 0, 2),
            'products_by_type': [{'type': t[0] or 'Uncategorized', 'count': t[1]} for t in type_counts]
        }), 200
        
    except Exception as e:
        return jsonify({"error": str(e)}), 400


# ------------------ BULK CREATE PRODUCTS ------------------
# Must be defined BEFORE /products/<int:id> to avoid route conflict
@product_bp.route("/products/bulk", methods=["POST"])
def bulk_create_products():
    try:
        data = request.get_json()
        products = data.get('products', [])
        
        if not products:
            return jsonify({"error": "No products provided"}), 400
        
        created_products = []
        errors = []
        
        for idx, product_data in enumerate(products):
            try:
                # Validate each product
                validation_errors = validate_product_data(product_data)
                if validation_errors:
                    errors.append({
                        'index': idx,
                        'errors': validation_errors,
                        'data': product_data
                    })
                    continue
                
                disc_percent = _get_float(product_data, "discPercent", "disc_percent", default=0.0)
                disc_amt = _get_float(product_data, "discAmt", "disc_amt", default=0.0)
                prefer_disc_amt = ("discAmt" in product_data or "disc_amt" in product_data) and disc_percent == 0 and disc_amt > 0

                # Create product
                product = Product(
                    name=_get_description(product_data),
                    model=(product_data.get("model") or "").strip(),
                    type=(product_data.get("type") or "").strip(),
                    watts=_parse_watts(product_data.get("watts")),
                    buy_price=_get_float(product_data, "buyPrice", "buy_price", default=0.0),
                    sell_price=_get_rate(product_data, 0.0),
                    quantity=_get_qty(product_data, 0),
                    per=((product_data.get("per") or "Nos").strip() or "Nos"),
                    disc_percent=disc_percent,
                    disc_amt=disc_amt,
                )
                
                product.calculate_values(prefer_disc_amt=prefer_disc_amt)
                db.session.add(product)
                created_products.append(product)
                
            except Exception as e:
                errors.append({
                    'index': idx,
                    'error': str(e),
                    'data': product_data
                })
        
        if created_products:
            db.session.commit()
        
        return jsonify({
            'created': [p.to_dict() for p in created_products],
            'errors': errors,
            'total_created': len(created_products),
            'total_errors': len(errors)
        }), 201 if created_products else 400
        
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ GET ALL PRODUCTS ------------------
@product_bp.route("/products", methods=["GET"])
def get_products():
    try:
        # Add pagination
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        
        # Add filtering
        product_type = request.args.get('type')
        min_price = request.args.get('min_price', type=float)
        max_price = request.args.get('max_price', type=float)
        
        query = Product.query
        
        if product_type:
            from sqlalchemy import func
            query = query.filter(func.lower(Product.type) == product_type.strip().lower())
        if min_price is not None:
            query = query.filter(Product.sell_price >= min_price)
        if max_price is not None:
            query = query.filter(Product.sell_price <= max_price)
        
        # Paginate results
        pagination = query.paginate(page=page, per_page=per_page, error_out=False)
        
        return jsonify({
            'items': [p.to_dict() for p in pagination.items],
            'total': pagination.total,
            'pages': pagination.pages,
            'current_page': page,
            'per_page': per_page
        }), 200
        
    except Exception as e:
        return jsonify({"error": str(e)}), 400


# ------------------ GET SINGLE PRODUCT ------------------
@product_bp.route("/products/<int:id>", methods=["GET"])
def get_product(id):
    try:
        product = Product.query.get_or_404(id)
        return jsonify(product.to_dict()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400


# ------------------ UPDATE PRODUCT ------------------
@product_bp.route("/products/<int:id>", methods=["PUT"])
def update_product(id):
    try:
        product = Product.query.get_or_404(id)
        data = request.get_json() or {}
        
        errors = validate_product_data(data, is_update=True)
        if errors:
            return jsonify({"errors": errors}), 400

        # Update only provided fields
        if "description" in data or "name" in data:
            product.name = _get_description(data)
        if data.get('model') is not None:
            product.model = data['model'].strip()
        if data.get('type') is not None:
            product.type = data['type'].strip()
        if 'watts' in data:
            product.watts = _parse_watts(data.get('watts'))
        if data.get('buyPrice') is not None:
            product.buy_price = float(data['buyPrice'] or 0)
        if "rate" in data or "sellPrice" in data:
            product.sell_price = _get_rate(data, 0.0)
        if "qty" in data or "quantity" in data:
            product.quantity = _get_qty(data, 0)
        if "per" in data:
            product.per = (data.get("per") or "Nos").strip() or "Nos"
        if "discPercent" in data or "disc_percent" in data:
            product.disc_percent = _get_float(data, "discPercent", "disc_percent", default=0.0)
        if "discAmt" in data or "disc_amt" in data:
            product.disc_amt = _get_float(data, "discAmt", "disc_amt", default=0.0)

        prefer_disc_amt = (
            ("discAmt" in data or "disc_amt" in data)
            and float(product.disc_percent or 0) == 0
            and float(product.disc_amt or 0) > 0
        )
        product.calculate_values(prefer_disc_amt=prefer_disc_amt)

        db.session.commit()

        return jsonify(product.to_dict()), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ DELETE PRODUCT ------------------
@product_bp.route("/products/<int:id>", methods=["DELETE"])
def delete_product(id):
    try:
        product = Product.query.get_or_404(id)

        db.session.delete(product)
        db.session.commit()

        return jsonify({"message": "Product deleted successfully"}), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400
