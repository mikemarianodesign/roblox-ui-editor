# /// script
# dependencies=["pillow"]
# ///
from PIL import Image
for d,n in (('r_coin','Coin spin'),('r_foil','Foil')):
    s=Image.new('RGBA',(1024,1024)); [s.paste(Image.open(f'{d}/{f:02d}.png'),(f%8*128,f//8*128)) for f in range(64)]; s.save(f'tex/{n}.png',optimize=True)
import glob,os
fs=sorted(glob.glob('tex/*.png')); s=Image.new('RGB',(6*340,3*340),(16,18,30))
for i,f in enumerate(fs):
    im=Image.open(f).convert('RGBA').resize((330,330)); s.paste(im,(i%6*340+5,i//6*340+5),im); print(os.path.basename(f),Image.open(f).size,os.path.getsize(f)//1024,'KB')
s.save('sheet.png')
