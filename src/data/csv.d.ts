declare module '*.csv' {
  const companies: import('./types').Company[]
  export default companies
}
