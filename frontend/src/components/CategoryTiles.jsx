import { catalogHref } from '../catalog/query.js';
import { CategoryIcon } from './CategoryIcon.jsx';
import { ProductImage } from './ProductImage.jsx';
import { catalogProductImage } from '../catalog/productImages.js';
const categoryPhotos = new Map([
  ['Malas', 'ML-002'], ['Mochilas', 'MC-001'], ['Almofadas', 'AL-001'],
  ['Carteiras', 'CT-003'], ['Acessórios', 'NC-001'], ['Escolar', 'ES-001'],
]);
export function CategoryTiles({ categories }) {
  return <div className="category-tiles">{categories.map(category => <a key={category.id}
    href={catalogHref({ category_id: category.id })} className="category-tile">
    <span className="category-icon">{categoryPhotos.has(category.name) ?
      <ProductImage src={catalogProductImage(categoryPhotos.get(category.name)).src} name={category.name} alt="" width="120" height="100" loading="lazy" decoding="async" /> :
      <CategoryIcon category={category} />}</span><strong>{category.name}</strong><span className="category-arrow" aria-hidden="true">↗</span>
  </a>)}</div>;
}
