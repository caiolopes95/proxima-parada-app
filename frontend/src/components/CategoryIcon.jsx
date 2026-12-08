import { Icon } from './Icon.jsx';

const iconsByCategory = new Map([
  ['Malas', 'suitcase'],
  ['Mochilas', 'backpack'],
  ['Almofadas', 'pillow'],
  ['Carteiras', 'wallet'],
  ['Acessórios', 'luggageTag'],
  ['Escolar', 'school'],
]);

export function CategoryIcon({ category }) {
  return <Icon name={iconsByCategory.get(category.name) || 'bag'} />;
}
