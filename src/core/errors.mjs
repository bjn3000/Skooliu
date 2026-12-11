export class DomainError extends Error {constructor(code,message){super(message);this.name='DomainError';this.code=code;}}
export function deny(){throw new DomainError('FORBIDDEN','غير مسموح بهذه العملية');}
export function requiredText(value,label){if(typeof value!=='string'||!value.trim()||value.length>200)throw new DomainError('INVALID_INPUT',label);return value.trim();}
