// Fixed ids so every agent can build and test against the same demo data.
export const SEED = {
  users: { member: "u_member", supporter: "u_supporter", developer: "u_dev" },
  developer: "d_dev",
  communities: { modding: "c_modding", porting: "c_porting", revival: "c_revival" },
  idea: "i_snake2048",
  project: "p_snake2048",
} as const;
