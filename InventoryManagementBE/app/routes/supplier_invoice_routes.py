from flask import Blueprint, request, jsonify
from app import db
from app.models.supplier_invoice import SupplierInvoice, SupplierInvoiceItem
from app.models.product import Product
from sqlalchemy import or_, func
from datetime import datetime
import traceback

supplier_invoice_bp = Blueprint('supplier_invoice', __name__)


def generate_supplier_invoice_number():
    """Generate a unique supplier invoice number (e.g. SI-000001)."""
    try:
        latest = SupplierInvoice.query.order_by(SupplierInvoice.id.desc()).first()
        next_num = (latest.id + 1) if latest else 1
        candidate = f"SI-{str(next_num).zfill(6)}"
        while SupplierInvoice.query.filter_by(invoice_number=candidate).first():
            next_num += 1
            candidate = f"SI-{str(next_num).zfill(6)}"
        return candidate
    except Exception:
        return f"SI-{datetime.now().strftime('%y%m%d%H%M%S')}"


def _build_supplier_invoice_item(invoice_id, idx, item_data):
    """Build a SupplierInvoiceItem and sync it with Product inventory (increasing stock or creating product)."""
    product_id = item_data.get('productId') or item_data.get('product_id')
    product = None
    if product_id and int(product_id) > 0:
        product = Product.query.get(int(product_id))
        if not product:
            return None, f"Product with ID {product_id} not found"

    try:
        qty = int(item_data.get('qty') if item_data.get('qty') is not None else item_data.get('quantity', 1))
        if qty < 1:
            qty = 1
        default_rate = product.sell_price if (product and product.sell_price is not None) else 0.0
        raw_rate = item_data.get('rate') if item_data.get('rate') is not None else item_data.get('price', default_rate)
        rate = float(raw_rate or 0)
        disc_percent = float(item_data.get('discPercent') if item_data.get('discPercent') is not None else item_data.get('disc_percent', 0) or 0)
        disc_amt = float(item_data.get('discAmt') if item_data.get('discAmt') is not None else item_data.get('disc_amt', 0) or 0)
    except (ValueError, TypeError) as e:
        return None, f"Invalid quantity, rate, or discount format: {str(e)}"

    description = (
        item_data.get('description')
        or item_data.get('productName')
        or item_data.get('name')
        or (product.name if product else '')
    ).strip()
    if not description:
        return None, "Description of Goods is required for each item"

    per = (item_data.get('per') or (product.per if product else 'Nos') or 'Nos').strip()
    product_type = (item_data.get('type') or item_data.get('productType') or (product.type if product else '') or '').strip()
    sno = int(item_data.get('sno') or (idx + 1))

    prefer_disc_amt = (
        ('discAmt' in item_data or 'disc_amt' in item_data)
        and disc_percent == 0
        and disc_amt > 0
    )

    # Sync with Product table: increase existing stock or create a new Product if custom
    if product:
        product.quantity = int(product.quantity or 0) + qty
        if not product.type and product_type:
            product.type = product_type
        if hasattr(product, 'calculate_values'):
            product.calculate_values()
    else:
        existing_product = Product.query.filter(
            func.lower(Product.name) == description.lower(),
            func.lower(func.coalesce(Product.per, 'Nos')) == per.lower()
        ).first()
        if existing_product:
            product = existing_product
            product.quantity = int(product.quantity or 0) + qty
            if not product.type and product_type:
                product.type = product_type
            if hasattr(product, 'calculate_values'):
                product.calculate_values()
        else:
            product = Product(
                name=description,
                type=product_type,
                buy_price=rate,
                sell_price=rate,
                quantity=qty,
                per=per,
                disc_percent=disc_percent,
                disc_amt=disc_amt,
            )
            product.calculate_values(prefer_disc_amt=prefer_disc_amt)
            db.session.add(product)
            db.session.flush()

    item = SupplierInvoiceItem(
        supplier_invoice_id=invoice_id,
        product_id=product.id,
        sno=sno,
        description=description,
        product_type=product_type,
        qty=qty,
        rate=rate,
        per=per,
        disc_percent=disc_percent,
        disc_amt=disc_amt,
    )
    item.calculate_totals(prefer_disc_amt=prefer_disc_amt)
    return item, None


@supplier_invoice_bp.route('/supplier-invoice/search-products', methods=['GET'])
def search_products_for_supplier_invoice():
    """Search all products (including out-of-stock) for supplier purchase invoices."""
    try:
        query = request.args.get('q', '').strip()
        if not query or len(query) < 2:
            return jsonify([]), 200

        products = Product.query.filter(
            or_(
                Product.name.ilike(f'%{query}%'),
                Product.type.ilike(f'%{query}%'),
                Product.model.ilike(f'%{query}%'),
            )
        ).limit(15).all()

        return jsonify([
            {
                'id': p.id,
                'name': p.name,
                'description': p.name,
                'type': p.type or '',
                'rate': float(p.sell_price or 0),
                'sellPrice': float(p.sell_price or 0),
                'per': p.per or 'Nos',
                'discPercent': float(p.disc_percent or 0),
                'discAmt': float(p.disc_amt or 0),
                'quantity': int(p.quantity or 0),
            }
            for p in products
        ]), 200
    except Exception as e:
        print(f"Supplier invoice product search error: {e}")
        return jsonify({'error': 'Failed to search products'}), 400


@supplier_invoice_bp.route('/supplier-invoice', methods=['GET'])
def get_supplier_invoices():
    """List supplier invoices with pagination and optional filters."""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        supplier_id = request.args.get('supplier_id', type=int)
        supplier_name = request.args.get('supplier_name')
        payment_status = request.args.get('payment_status')

        query = SupplierInvoice.query
        if supplier_id:
            query = query.filter(SupplierInvoice.supplier_id == supplier_id)
        if supplier_name:
            query = query.filter(
                or_(
                    SupplierInvoice.supplier_name.ilike(f'%{supplier_name}%'),
                    SupplierInvoice.supplier_company.ilike(f'%{supplier_name}%'),
                )
            )
        if payment_status:
            query = query.filter(SupplierInvoice.payment_status == payment_status)

        query = query.order_by(SupplierInvoice.created_at.desc())
        paginated = query.paginate(page=page, per_page=per_page, error_out=False)

        return jsonify({
            'success': True,
            'items': [inv.to_dict() for inv in paginated.items],
            'total': paginated.total,
            'page': page,
            'per_page': per_page,
            'pages': paginated.pages,
        }), 200
    except Exception as e:
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@supplier_invoice_bp.route('/supplier-invoice/<int:id>', methods=['GET'])
def get_supplier_invoice(id):
    """Get single supplier invoice."""
    try:
        inv = SupplierInvoice.query.get(id)
        if not inv:
            return jsonify({'success': False, 'error': 'Supplier invoice not found'}), 404
        return jsonify({'success': True, 'invoice': inv.to_dict()}), 200
    except Exception as e:
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@supplier_invoice_bp.route('/supplier-invoice', methods=['POST'])
def create_supplier_invoice():
    """Create a new supplier invoice and increase product stock for linked items."""
    try:
        data = request.get_json() or {}
        supplier_name = (data.get('supplierName') or data.get('supplier_name') or '').strip()
        if not supplier_name:
            return jsonify({'success': False, 'error': 'Supplier name is required'}), 400

        if not data.get('items') or len(data['items']) == 0:
            return jsonify({'success': False, 'error': 'At least one item is required'}), 400

        try:
            invoice_date = datetime.strptime(
                data.get('invoiceDate', datetime.now().strftime('%Y-%m-%d')),
                '%Y-%m-%d'
            ).date()
        except (ValueError, TypeError):
            invoice_date = datetime.now().date()

        custom_inv_no = (data.get('invoiceNumber') or data.get('invoice_number') or '').strip()
        if custom_inv_no:
            if SupplierInvoice.query.filter_by(invoice_number=custom_inv_no).first():
                return jsonify({'success': False, 'error': f'INV.No "{custom_inv_no}" already exists'}), 400
            inv_number = custom_inv_no
        else:
            inv_number = generate_supplier_invoice_number()

        bill_type = (data.get('billType') or data.get('bill_type') or 'CREDIT').strip().upper()
        old_balance = float(data.get('oldBalance') or data.get('old_balance') or 0)
        received_amt = float(data.get('receivedAmt') or data.get('received_amt') or 0)
        cr_dr_note = float(data.get('crDrNote') or data.get('cr_dr_note') or 0)
        manual_total_balance = data.get('totalBalance') if data.get('totalBalance') not in (None, '') else data.get('total_balance')

        inv = SupplierInvoice(
            invoice_number=inv_number,
            supplier_id=data.get('supplierId') or data.get('supplier_id'),
            supplier_name=supplier_name,
            supplier_company=(data.get('supplierCompany') or data.get('supplier_company') or '').strip(),
            supplier_address=(data.get('supplierAddress') or data.get('supplier_address') or '').strip(),
            supplier_phone=(data.get('supplierPhone') or data.get('supplier_phone') or '').strip(),
            store_name=(data.get('storeName') or data.get('store_name') or '').strip(),
            store_address=(data.get('storeAddress') or data.get('store_address') or '').strip(),
            store_phone=(data.get('storePhone') or data.get('store_phone') or '').strip(),
            invoice_date=invoice_date,
            bill_type=bill_type,
            old_balance=old_balance,
            received_amt=received_amt,
            cr_dr_note=cr_dr_note,
            payment_method=data.get('paymentMethod', bill_type.lower()),
            payment_status=data.get('paymentStatus', 'unpaid'),
            notes=data.get('notes', '** Goods once sold cannot be taken back or exchanged **'),
            status=data.get('status', 'pending'),
        )
        db.session.add(inv)
        db.session.flush()

        for idx, item_data in enumerate(data['items']):
            item, err = _build_supplier_invoice_item(inv.id, idx, item_data)
            if err:
                db.session.rollback()
                return jsonify({'success': False, 'error': err}), 400
            inv.items.append(item)

        inv.calculate_totals(
            manual_total_balance=float(manual_total_balance) if manual_total_balance not in (None, '') else None
        )

        if not data.get('paymentStatus'):
            if inv.received_amt >= inv.net_amount and inv.net_amount > 0:
                inv.payment_status = 'paid'
            elif inv.received_amt > 0:
                inv.payment_status = 'partial'
            else:
                inv.payment_status = 'unpaid'

        if inv.payment_status == 'paid':
            inv.payment_date = datetime.now()

        db.session.commit()
        return jsonify({
            'success': True,
            'message': 'Supplier invoice created successfully',
            'invoice': inv.to_dict(),
            'invoiceNumber': inv.invoice_number,
        }), 201
    except Exception as e:
        db.session.rollback()
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@supplier_invoice_bp.route('/supplier-invoice/<int:id>', methods=['PUT'])
def update_supplier_invoice(id):
    """Update supplier invoice and reconcile linked product stock."""
    try:
        inv = SupplierInvoice.query.get(id)
        if not inv:
            return jsonify({'success': False, 'error': 'Supplier invoice not found'}), 404

        data = request.get_json() or {}

        if 'invoiceNumber' in data and (data['invoiceNumber'] or '').strip():
            new_no = data['invoiceNumber'].strip()
            existing = SupplierInvoice.query.filter(
                SupplierInvoice.invoice_number == new_no,
                SupplierInvoice.id != inv.id
            ).first()
            if existing:
                return jsonify({'success': False, 'error': f'INV.No "{new_no}" already exists'}), 400
            inv.invoice_number = new_no

        if 'supplierId' in data:
            inv.supplier_id = data['supplierId']
        if 'supplierName' in data:
            inv.supplier_name = (data['supplierName'] or '').strip()
        if 'supplierCompany' in data:
            inv.supplier_company = (data['supplierCompany'] or '').strip()
        if 'supplierAddress' in data:
            inv.supplier_address = (data['supplierAddress'] or '').strip()
        if 'supplierPhone' in data:
            inv.supplier_phone = (data['supplierPhone'] or '').strip()
        if 'storeName' in data:
            inv.store_name = (data['storeName'] or '').strip()
        if 'storeAddress' in data:
            inv.store_address = (data['storeAddress'] or '').strip()
        if 'storePhone' in data:
            inv.store_phone = (data['storePhone'] or '').strip()
        if 'billType' in data:
            inv.bill_type = (data['billType'] or 'CREDIT').strip().upper()
        if 'invoiceDate' in data:
            try:
                inv.invoice_date = datetime.strptime(data['invoiceDate'], '%Y-%m-%d').date()
            except (ValueError, TypeError):
                pass
        if 'oldBalance' in data:
            inv.old_balance = float(data['oldBalance'] or 0)
        if 'receivedAmt' in data:
            inv.received_amt = float(data['receivedAmt'] or 0)
        if 'crDrNote' in data:
            inv.cr_dr_note = float(data['crDrNote'] or 0)
        if 'paymentMethod' in data:
            inv.payment_method = data['paymentMethod']
        if 'paymentStatus' in data:
            old_status = inv.payment_status
            inv.payment_status = data['paymentStatus']
            if old_status != 'paid' and inv.payment_status == 'paid':
                inv.payment_date = datetime.now()
        if 'notes' in data:
            inv.notes = data['notes']

        if 'items' in data and len(data['items']) > 0:
            # Reverse previously added stock
            for old_item in inv.items:
                if old_item.product_id and old_item.product_id > 0:
                    product = Product.query.get(old_item.product_id)
                    if product:
                        product.quantity = max(0, int(product.quantity or 0) - int(old_item.qty or 0))
                        if hasattr(product, 'calculate_values'):
                            product.calculate_values()

            inv.items.clear()
            db.session.flush()

            for idx, item_data in enumerate(data['items']):
                item, err = _build_supplier_invoice_item(inv.id, idx, item_data)
                if err:
                    db.session.rollback()
                    return jsonify({'success': False, 'error': err}), 400
                inv.items.append(item)

        manual_total_balance = data.get('totalBalance') if data.get('totalBalance') not in (None, '') else data.get('total_balance')
        inv.calculate_totals(
            manual_total_balance=float(manual_total_balance) if manual_total_balance not in (None, '') else None
        )

        db.session.commit()
        return jsonify({
            'success': True,
            'message': 'Supplier invoice updated successfully',
            'invoice': inv.to_dict(),
        }), 200
    except Exception as e:
        db.session.rollback()
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@supplier_invoice_bp.route('/supplier-invoice/<int:id>', methods=['DELETE'])
def delete_supplier_invoice(id):
    """Delete supplier invoice and reverse added stock."""
    try:
        inv = SupplierInvoice.query.get(id)
        if not inv:
            return jsonify({'success': False, 'error': 'Supplier invoice not found'}), 404

        for item in inv.items:
            if item.product_id and item.product_id > 0:
                product = Product.query.get(item.product_id)
                if product:
                    product.quantity = max(0, int(product.quantity or 0) - int(item.qty or 0))
                    if hasattr(product, 'calculate_values'):
                        product.calculate_values()

        db.session.delete(inv)
        db.session.commit()
        return jsonify({'success': True, 'message': 'Supplier invoice deleted successfully'}), 200
    except Exception as e:
        db.session.rollback()
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500


@supplier_invoice_bp.route('/supplier-invoice/<int:id>/payment', methods=['PATCH'])
def update_supplier_invoice_payment(id):
    """Update payment status / bill type on a supplier invoice."""
    try:
        inv = SupplierInvoice.query.get(id)
        if not inv:
            return jsonify({'success': False, 'error': 'Supplier invoice not found'}), 404

        data = request.get_json() or {}
        payment_status = data.get('paymentStatus')
        payment_method = data.get('paymentMethod')

        if payment_status:
            old_status = inv.payment_status
            inv.payment_status = payment_status
            if old_status != 'paid' and payment_status == 'paid':
                inv.payment_date = datetime.now()

        if payment_method:
            inv.payment_method = payment_method
            inv.bill_type = payment_method.upper()

        db.session.commit()
        return jsonify({
            'success': True,
            'message': 'Payment status updated successfully',
            'invoice': inv.to_dict(),
        }), 200
    except Exception as e:
        db.session.rollback()
        traceback.print_exc()
        return jsonify({'success': False, 'error': str(e)}), 500
