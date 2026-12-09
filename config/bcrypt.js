// Both implementations read and write standard bcrypt hashes.
let bcrypt;
try {
  bcrypt = (await import("bcrypt")).default;
} catch (error) {
  if (
    error.code !== "ERR_MODULE_NOT_FOUND" &&
    error.code !== "ERR_DLOPEN_FAILED"
  )
    throw error;
  bcrypt = (await import("bcryptjs")).default;
}
export default bcrypt;
