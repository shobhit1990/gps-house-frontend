export interface UserPermissionFlags {
	view: boolean;
	add: boolean;
	edit: boolean;
	delete: boolean;
	filter: boolean;
	print: boolean;
	excel: boolean;
}

export interface CreateUserPermissionRequest extends UserPermissionFlags {
	userId: string;
	menuItemId: string;
}

export type UpdateUserPermissionRequest = Partial<UserPermissionFlags> & {
	userId?: string;
	menuItemId?: string;
};

export interface UserPermissionRecord extends UserPermissionFlags {
	id: string;
	externalId: string;
	userId: string;
	menuItemId: string;
}

export interface UserPermissionListParams {
	page?: number;
	limit?: number;
	userId?: string;
}
