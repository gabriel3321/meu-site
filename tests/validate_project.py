import json, os

def run_validation():
    with open("data/catalog.json", "r", encoding="utf-8") as f:
        catalog = json.load(f)
    assert len(catalog["categories"]) == 12, "Deve conter 12 categorias"
    assert len(catalog["banners"]) == 5, "Deve conter 5 banners"
    assert len(catalog["products"]) >= 60, "Deve conter ao menos 60 produtos"

    for item in catalog["banners"] + catalog["categories"] + catalog["products"]:
        assert os.path.isfile(item["image"]), f"Imagem ausente: {item['image']}"
        assert os.path.getsize(item["image"]) > 0, f"Imagem vazia: {item['image']}"

    print("QA OK: 12 categorias, 5 banners e 60 produtos validados com sucesso!")

if __name__ == "__main__":
    run_validation()
