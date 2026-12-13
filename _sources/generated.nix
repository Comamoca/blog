# nvfetcher 管理ソースのうち pkgs/vite-plus が必要とする vite-plus-cli-* のみを
# 抜粋したサブセット (原本: dotfiles/_sources/generated.nix)。vp を更新する際は
# nvfetcher でバイナリの version/hash を再計算し、この4エントリを同期させること。
{
  fetchgit,
  fetchurl,
  fetchFromGitHub,
  dockerTools,
}:
{
  vite-plus-cli-darwin-arm64 = {
    pname = "vite-plus-cli-darwin-arm64";
    version = "1.10.0";
    src = fetchurl {
      url = "https://registry.npmjs.org/@voidzero-dev/vite-plus-cli-darwin-arm64/-/vite-plus-cli-darwin-arm64-1.10.0.tgz";
      sha256 = "sha256-BQoIT4EwyTgL2Y3PQZ1yPYVpSd32Urpl9chkIJOATAo=";
    };
  };
  vite-plus-cli-darwin-x64 = {
    pname = "vite-plus-cli-darwin-x64";
    version = "1.10.0";
    src = fetchurl {
      url = "https://registry.npmjs.org/@voidzero-dev/vite-plus-cli-darwin-x64/-/vite-plus-cli-darwin-x64-1.10.0.tgz";
      sha256 = "sha256-32r2JRUg5DU269fTVag8TZgw8p+fxZpRWqjRo9rg+Bk=";
    };
  };
  vite-plus-cli-linux-arm64-gnu = {
    pname = "vite-plus-cli-linux-arm64-gnu";
    version = "1.10.0";
    src = fetchurl {
      url = "https://registry.npmjs.org/@voidzero-dev/vite-plus-cli-linux-arm64-gnu/-/vite-plus-cli-linux-arm64-gnu-1.10.0.tgz";
      sha256 = "sha256-lFrYUdyieahFE5knZ/Gp3UdPV+Nn1YDQu4FMKG3eR18=";
    };
  };
  vite-plus-cli-linux-x64-gnu = {
    pname = "vite-plus-cli-linux-x64-gnu";
    version = "1.10.0";
    src = fetchurl {
      url = "https://registry.npmjs.org/@voidzero-dev/vite-plus-cli-linux-x64-gnu/-/vite-plus-cli-linux-x64-gnu-1.10.0.tgz";
      sha256 = "sha256-rCl6ayhfkY1bnSRYCduYCMfK7LNyUrYIVRlOekN6pkI=";
    };
  };
}
