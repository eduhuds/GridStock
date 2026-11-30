import { isValidCpf } from './cpf';
export function normalizeTaxId(value:unknown) {
  const text=String(value ?? '').trim().toUpperCase();
  return /^[A-Z0-9.\/\-\s]+$/.test(text)?text.replace(/[.\/\-\s]/g,''):'';
}
// Receita Federal: CNPJ numeric or alphanumeric, ASCII minus 48, modulo 11.
// Check digits validate format, not identity or ownership.
export function isValidCnpj(value:unknown) {
  const id=normalizeTaxId(value);
  if(!/^[A-Z0-9]{12}\d{2}$/.test(id) || /^(.)\1{13}$/.test(id))return false;
  for(let length=12;length<=13;length++) {
    const weights=length===12?[5,4,3,2,9,8,7,6,5,4,3,2]:[6,5,4,3,2,9,8,7,6,5,4,3,2];
    const sum=weights.reduce((total,w,i)=>total+(id.charCodeAt(i)-48)*w,0),remainder=sum%11;
    if(Number(id[length])!==(remainder<2?0:11-remainder))return false;
  }
  return true;
}
export function requireTaxId(value:unknown):string {
  const id=normalizeTaxId(value);
  if(!isValidCpf(id) && !isValidCnpj(id))throw new Error('Informe um CPF ou CNPJ válido.');
  return id;
}
