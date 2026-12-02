import java.lang.reflect.*;
public class T { public static void main(String[] a) throws Exception {
  long seed = Long.parseLong(a[0]);
  Class<?> X = Class.forName("net.minecraft.world.level.levelgen.XoroshiroRandomSource");
  
  for (int i = 1; i < a.length; i++) {
    Object src = X.getConstructor(long.class).newInstance(seed);
    Object fac = X.getMethod("m_188582_").invoke(src);
    
    Method from = null; for (Method m : fac.getClass().getMethods()) if (m.getName().equals("m_214111_")) from = m;
    from.setAccessible(true);
    Object r = from.invoke(fac, a[i]);
    Method ni = null; for (Method m : r.getClass().getMethods()) if (m.getName().equals("m_188503_") && m.getParameterCount()==1) ni = m;
    ni.setAccessible(true);
    System.out.println(a[i] + " " + (40 + (int) ni.invoke(r, 74)));
  }
}}
