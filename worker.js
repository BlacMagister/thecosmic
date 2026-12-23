// Retain existing namespace without serving the retired application.
export class Relay { async fetch(){return new Response("Gone",{status:410})} }
export default {fetch(){return new Response("Not found",{status:404})}}
