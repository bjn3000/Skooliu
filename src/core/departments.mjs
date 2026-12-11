export const schoolDepartments=Object.freeze([{value:'boys',label:'البنين'},{value:'girls',label:'البنات'}]);
export const validDepartment=value=>schoolDepartments.some(item=>item.value===value);
