import { formatPrice, stockLabel } from '../catalog/presentation.js';
import { productHref } from '../routing/router.js';
import { ProductImage } from './ProductImage.jsx';
import { catalogProductImage } from '../catalog/productImages.js';
import { FavoriteButton } from './FavoriteButton.jsx';

export function ProductCard({ product, linkToCatalog = false }) {
  const stock = stockLabel(product.stock);
  const image = catalogProductImage(product.sku);
  return <article className={`product-card ${stock.kind}`}>
    <FavoriteButton product={product} />
    <a className="product-image product-image-link" href={productHref(product.id)} aria-label={`Ver detalhes de ${product.name}`}>
      <ProductImage path={product.image_url} name={product.name} loading="lazy" decoding="async" width="320" height="260"
        {...(image ? { src: image.src, alt: `Imagem ilustrativa de ${product.name}, cor ${image.color}` } : {})} />
      <span className="image-caption">Imagem ilustrativa</span></a>
    <div className="product-info"><span className="product-category">{product.category.name}</span>
      <p className="product-brand">{product.brand}</p>
      <h3><a href={productHref(product.id)}>{product.name}</a></h3>
      <p className="product-size">{product.size}</p><p className="product-price">{formatPrice(product.price)}</p>
      <span className={`stock-badge ${stock.kind}`}><span aria-hidden="true">●</span> {stock.label}</span>
    </div>
  </article>;
}
