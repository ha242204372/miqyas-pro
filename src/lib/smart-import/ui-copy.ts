export function rejectedFilesNotice(count: number) {
  return count === 1 ? "1 file was not added" : `${count} files were not added`;
}
