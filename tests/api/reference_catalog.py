"""Independent expected catalog from the two approved sources, never from API results."""
import json
from decimal import Decimal
from scripts.import_catalog import SOURCE, validate_catalog

def reference_source():
    source = validate_catalog()
    school = json.loads((SOURCE.parent / 'catalogo-escolar.json').read_text(encoding='utf-8'))
    for product in school['products']:
        item = {key: value for key, value in product.items() if key not in ('prompt', 'is_active')}
        item['category'] = school['category']
        item['price'] = Decimal(item['price'])
        source.append(item)
    return source
