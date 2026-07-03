import { categories } from "../data/mockData";

interface Props {
  activeCategory: string | null;
  onSelect: (id: string | null) => void;
}

export default function CategorySidebar({ activeCategory, onSelect }: Props) {
  return (
    <nav className="category-sidebar">
      <button className={activeCategory === null ? "cat-btn active" : "cat-btn"} onClick={() => onSelect(null)}>
        All Items
      </button>
      {categories.map((c) => (
        <button
          key={c.id}
          className={activeCategory === c.id ? "cat-btn active" : "cat-btn"}
          onClick={() => onSelect(c.id)}
        >
          {c.name}
        </button>
      ))}
    </nav>
  );
}
