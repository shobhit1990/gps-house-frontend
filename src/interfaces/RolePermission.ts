export interface RolePermissionFlags {
	view: boolean;
	add: boolean;
	edit: boolean;
	delete: boolean;
}

export interface CreateRolePermissionRequest extends RolePermissionFlags {
	roleId: string;
	menuItemId: string;
}

export type UpdateRolePermissionRequest = Partial<RolePermissionFlags> & {
	roleId?: string;
	menuItemId?: string;
};

export interface RolePermissionRecord extends RolePermissionFlags {
	id: string;
	externalId: string;
	roleId: string;
	menuItemId: string;
}

export interface RolePermissionListParams {
	roleId?: string;
}
