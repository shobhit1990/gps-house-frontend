import type { MenuItem } from "@/interfaces/Menu";

export type PermissionMenuRow = {
	menuItemId: string;
	label: string;
	depth: number;
	hasChildren: boolean;
	parentId: string | null;
};

export function flattenPermissionMenus(menus: MenuItem[], depth = 0, parentId: string | null = null): PermissionMenuRow[] {
	const rows: PermissionMenuRow[] = [];

	for (const menu of menus) {
		const menuItemId = String(menu.id ?? "").trim();
		if (!menuItemId) continue;

		const children = Array.isArray(menu.children) ? menu.children : [];
		rows.push({
			menuItemId,
			label: menu.label || menu.key || "Untitled",
			depth,
			hasChildren: children.length > 0,
			parentId,
		});

		if (children.length > 0) {
			rows.push(...flattenPermissionMenus(children, depth + 1, menuItemId));
		}
	}

	return rows;
}
